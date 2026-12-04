// Runs the Supabase rules (supabase/schema.sql and the migrations) on PGlite,
// a real Postgres in WebAssembly, and prints one JSON result per check.
// Used by __tests__/supabase-rls.test.ts (jest can't load PGlite itself).
// Requests run as the anon or authenticated role with the caller's user id,
// like PostgREST, so only the policies and triggers stop them.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const ids = {
  admin: "00000000-0000-4000-8000-000000000001",
  user: "00000000-0000-4000-8000-000000000002",
  other: "00000000-0000-4000-8000-000000000003",
};
const folder = "11111111-1111-4111-8111-111111111111";

// What Supabase provides that the schema needs: the API roles, auth.users,
// auth.uid() (from the request's user id) and the storage tables.
const supabaseStandIn = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
grant usage on schema public to anon, authenticated, service_role;
-- Supabase grants table rights to the API roles by default and relies on
-- row-level security (the feedback migration revokes them for its table).
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
create schema auth;
create table auth.users (
  id uuid primary key, email text, raw_user_meta_data jsonb default '{}'
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
create schema storage;
create table storage.buckets (
  id text primary key, name text, public boolean,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid default auth.uid()
);
create function storage.foldername(name text) returns text[] language sql
immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;
grant execute on function storage.foldername(text) to anon, authenticated;
`;


let db;

/** Runs SQL as an API caller: a guest (anon) or a signed-in user. */
async function as(who, sql, params = []) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
    who === "guest" ? "" : ids[who],
  ]);
  await db.exec(`set role ${who === "guest" ? "anon" : "authenticated"}`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role");
  }
}
/** Runs SQL as a signed-in user given by id (a second admin). */
async function asUser(id, sql, params = []) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec("set role authenticated");
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role");
  }
}
/** Runs SQL as the project owner (the Supabase dashboard / SQL editor). */
async function owner(sql, params = []) {
  await db.exec("reset role");
  return db.query(sql, params);
}

// Minimal describe / it / expect, run in order.
const cases = [];
let group = "";
const describe = (name, fn) => {
  group = name;
  fn();
  group = "";
};
const it = (name, fn) => cases.push({ name: `${group}: ${name}`, fn });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fail = (msg) => {
  throw new Error(msg);
};
function expect(actual) {
  return {
    toBe: (v) => actual === v || fail(`expected ${JSON.stringify(v)}, got ${JSON.stringify(actual)}`),
    toEqual: (v) => same(actual, v) || fail(`expected ${JSON.stringify(v)}, got ${JSON.stringify(actual)}`),
    toMatchObject: (v) => {
      for (const [k, val] of Object.entries(v))
        if (!same(actual?.[k], val))
          fail(`expected ${k} ${JSON.stringify(val)}, got ${JSON.stringify(actual?.[k])}`);
    },
    toMatch: (re) => re.test(String(actual)) || fail(`expected ${JSON.stringify(actual)} to match ${re}`),
    toBeGreaterThan: (n) => actual > n || fail(`expected more than ${n}, got ${actual}`),
    toHaveLength: (n) => actual.length === n || fail(`expected length ${n}, got ${actual.length}`),
    rejects: {
      toThrow: async (pattern) => {
        try {
          await actual;
        } catch (e) {
          if (pattern && !pattern.test(String(e.message ?? e)))
            fail(`threw "${e.message}", expected ${pattern}`);
          return;
        }
        fail(`expected an error${pattern ? ` matching ${pattern}` : ""}`);
      },
    },
    resolves: {
      toMatchObject: async (v) => {
        const r = await actual;
        for (const [k, val] of Object.entries(v))
          if (!same(r[k], val)) fail(`expected ${k} ${JSON.stringify(val)}, got ${JSON.stringify(r[k])}`);
      },
    },
  };
}

describe("roles", () => {
  it("is_admin() is true only for the admin", async () => {
    const check = async (who) =>
      (await as(who, "select public.is_admin() as a")).rows[0]
        .a;
    expect(await check("admin")).toBe(true);
    expect(await check("user")).toBe(false);
    expect(await check("guest")).toBe(false);
  });

  it("nobody can change a role from the API, admins included", async () => {
    await expect(
      as(
        "user",
        "update public.profiles set role = 'admin' where user_id = auth.uid()",
      ),
    ).rejects.toThrow(/Roles are set by the project owner only/);
    // An admin can't demote themselves or promote anyone.
    await expect(
      as(
        "admin",
        "update public.profiles set role = 'user' where user_id = auth.uid()",
      ),
    ).rejects.toThrow(/Roles are set by the project owner only/);
    const other = await as(
      "admin",
      "update public.profiles set role = 'admin' where user_id = $1 returning 1",
      [ids.user],
    );
    expect(other.rows).toHaveLength(0); // not their row: no rows touched
    const roles = await owner(
      "select username, role from public.profiles order by username",
    );
    expect(roles.rows).toEqual([
      { username: "admin", role: "admin" },
      { username: "other", role: "user" },
      { username: "user", role: "user" },
    ]);
  });

  it("users still change their own name and username", async () => {
    await as(
      "user",
      "update public.profiles set first_name = 'Jo', username = 'jo_n' where user_id = auth.uid()",
    );
    const row = await owner(
      "select username, first_name from public.profiles where user_id = $1",
      [ids.user],
    );
    expect(row.rows[0]).toEqual({ username: "jo_n", first_name: "Jo" });
  });
});

describe("watch line", () => {
  it("a non-admin can't set a watch line, even directly", async () => {
    await expect(
      as(
        "user",
        "update public.profiles set watch_line = 0.7 where user_id = auth.uid()",
      ),
    ).rejects.toThrow(/Only City admins can set a watch line/);
  });

  it("an admin sets only their own, within 0.05 to 1.50", async () => {
    await as(
      "admin",
      "update public.profiles set watch_line = 0.75 where user_id = auth.uid()",
    );
    await expect(
      as(
        "admin",
        "update public.profiles set watch_line = 2 where user_id = auth.uid()",
      ),
    ).rejects.toThrow();
    // Someone else's row isn't theirs to change.
    const touched = await as(
      "admin",
      "update public.profiles set watch_line = 0.5 where user_id = $1 returning 1",
      [ids.other],
    );
    expect(touched.rows).toHaveLength(0);
    const lines = await owner(
      "select username, watch_line from public.profiles order by username",
    );
    expect(lines.rows).toEqual([
      { username: "admin", watch_line: "0.75" },
      { username: "jo_n", watch_line: null },
      { username: "other", watch_line: null },
    ]);
  });
});

describe("feedback", () => {
  const send = (who, extra = "") =>
    as(
      who,
      `insert into public.feedback (id, category, subject, message, photo_paths${extra ? ", segment_key" : ""})
       values (gen_random_uuid(), 'road', 'Pothole', 'Deep pothole by the curb.', '{}'${extra ? `, '${extra}'` : ""})`,
    );

  it("a guest sends feedback with photos in a new folder", async () => {
    for (const n of [0, 1, 2])
      await as(
        "guest",
        "insert into storage.objects (bucket_id, name) values ('feedback-photos', $1)",
        [`${folder}/${n}.jpg`],
      );
    // A 4th photo, a file outside a feedback folder and another bucket fail.
    await expect(
      as(
        "guest",
        "insert into storage.objects (bucket_id, name) values ('feedback-photos', $1)",
        [`${folder}/3.jpg`],
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(
        "guest",
        "insert into storage.objects (bucket_id, name) values ('feedback-photos', 'evil.jpg')",
      ),
    ).rejects.toThrow(/row-level security/);
    await as(
      "guest",
      `insert into public.feedback (id, category, subject, message, photo_paths, lat, lng, name, email)
       values ($1, 'road', 'Pothole on Lindsey', 'Deep pothole by the curb.', $2, 35.2, -97.4, 'Pat', 'pat@example.test')`,
      [folder, [`${folder}/0.jpg`, `${folder}/1.jpg`, `${folder}/2.jpg`]],
    );
    // Once sent, only its sender can add photos while editing (20 minutes,
    // 20261202_feedback_edits.sql); after that the folder is closed.
    await owner(
      "update public.feedback set created_at = now() - interval '21 minutes' where id = $1",
      [folder],
    );
    await expect(
      as(
        "guest",
        "insert into storage.objects (bucket_id, name) values ('feedback-photos', $1)",
        [`${folder}/9.jpg`],
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("checks what's sent: status new, own user id, photos in its folder", async () => {
    await expect(
      as(
        "guest",
        "insert into public.feedback (category, message, status) values ('road', 'x', 'read')",
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(
        "user",
        "insert into public.feedback (category, message, user_id) values ('road', 'x', $1)",
        [ids.other],
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(
        "guest",
        "insert into public.feedback (category, message, photo_paths) values ('road', 'x', $1)",
        [[`${folder}/0.jpg`]],
      ),
    ).rejects.toThrow(/feedback_photo_paths_ok/);
    await expect(
      as(
        "guest",
        "insert into public.feedback (category, message) values ('road', $1)",
        ["x".repeat(2001)],
      ),
    ).rejects.toThrow();
    await send("user", "LINDSEY ST | 03");
  });

  it("guests and non-admins can't read feedback or its photos", async () => {
    await expect(as("guest", "select * from public.feedback")).rejects.toThrow(
      /permission denied/,
    );
    const other = await as("other", "select id, message from public.feedback");
    expect(other.rows).toHaveLength(0);
    const photos = await as(
      "user",
      "select * from storage.objects where bucket_id = 'feedback-photos'",
    );
    expect(photos.rows).toHaveLength(0);
    // A sender sees only their own ("My reports").
    const mine = await as(
      "user",
      "select subject from public.feedback",
    );
    expect(mine.rows).toEqual([{ subject: "Pothole" }]);
  });

  it("non-admins can't change, archive or delete feedback", async () => {
    const changed = await as(
      "user",
      "update public.feedback set status = 'archived' returning 1",
    );
    expect(changed.rows).toHaveLength(0);
    await expect(as("user", "delete from public.feedback")).rejects.toThrow(
      /permission denied/,
    );
  });

  it("an admin reads it all, marks read/unread and archives", async () => {
    const all = await as(
      "admin",
      "select subject, photo_paths as photos from public.feedback order by created_at",
    );
    expect(all.rows.map((r) => r.subject).sort()).toEqual([
      "Pothole",
      "Pothole on Lindsey",
    ]);
    const photos = await as(
      "admin",
      "select name from storage.objects where bucket_id = 'feedback-photos'",
    );
    expect(photos.rows).toHaveLength(3);
    for (const status of ["read", "new", "archived"])
      await as("admin", "update public.feedback set status = $1 where id = $2", [
        status,
        folder,
      ]);
    const row = await owner(
      "select status from public.feedback where id = $1",
      [folder],
    );
    expect(row.rows[0].status).toBe("archived");
  });

  it("an admin can't delete feedback or change anything but its status", async () => {
    await expect(as("admin", "delete from public.feedback")).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      as("admin", "update public.feedback set message = 'edited'"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as("admin", "update public.feedback set photo_paths = '{}'"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(
        "admin",
        "delete from storage.objects where bucket_id = 'feedback-photos' returning 1",
      ),
    ).resolves.toMatchObject({ rows: [] });
    const count = await owner(
      "select count(*)::int as n from public.feedback",
    );
    expect(count.rows[0].n).toBe(2);
  });

  it("an admin can't change other people's data", async () => {
    const touched = await as(
      "admin",
      "update public.profiles set first_name = 'X' where user_id <> auth.uid() returning 1",
    );
    expect(touched.rows).toHaveLength(0);
    const read = await as(
      "admin",
      "select * from public.profiles where user_id <> auth.uid()",
    );
    expect(read.rows).toHaveLength(0);
    const versions = await as(
      "admin",
      "select * from public.saved_versions",
    );
    expect(versions.rows).toHaveLength(0);
  });

  it("limits a signed-in sender to 10 messages a day", async () => {
    for (let i = 0; i < 9; i++) await send("other");
    await send("other");
    await expect(send("other")).rejects.toThrow(/Daily feedback limit/);
  });
});

// ---- Editing for 20 minutes (20261202_feedback_edits.sql) ------------------
describe("editing", () => {
  const key = "a".repeat(64); // the device's edit key (random in the app)
  const guestReport = "22222222-2222-4222-8222-222222222222";
  const userReport = "33333333-3333-4333-8333-333333333333";
  const hash = async (k) =>
    (await owner("select public.feedback_key_hash($1) as h", [k])).rows[0].h;
  const age = (id, minutes) =>
    owner(
      `update public.feedback set created_at = now() - interval '${minutes} minutes' where id = $1`,
      [id],
    );
  const edit = (who, id, k, message = "Edited text.", photos = []) =>
    as(
      who,
      "select public.edit_feedback($1, $2, 'traffic', 'New subject', $3, 'Pat', null, null, 35.2, -97.4, $4)",
      [id, k, message, photos],
    );
  const row = async (id) =>
    (
      await owner(
        "select category, subject, message, status, edited_at is not null as edited, photo_paths from public.feedback where id = $1",
        [id],
      )
    ).rows[0];

  it("sends with only the key's hash stored", async () => {
    await as(
      "guest",
      "insert into public.feedback (id, category, message, edit_key_hash) values ($1, 'road', 'Original.', $2)",
      [guestReport, await hash(key)],
    );
    await as(
      "user",
      "insert into public.feedback (id, user_id, category, message) values ($1, auth.uid(), 'road', 'Mine.')",
      [userReport],
    );
    // Nobody reads the hash back, admins included.
    await expect(
      as("admin", "select edit_key_hash from public.feedback"),
    ).rejects.toThrow(/permission denied/);
    // A new report can't arrive already "edited".
    await expect(
      as(
        "guest",
        "insert into public.feedback (category, message, edited_at) values ('road', 'x', now())",
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("a guest edits with the device's key at 19 minutes", async () => {
    await age(guestReport, 19);
    await edit("guest", guestReport, key);
    expect(await row(guestReport)).toEqual({
      category: "traffic",
      subject: "New subject",
      message: "Edited text.",
      status: "new",
      edited: true,
      photo_paths: [],
    });
  });

  it("fails at 21 minutes, for guests and signed-in senders", async () => {
    await age(guestReport, 21);
    await expect(edit("guest", guestReport, key, "Late.")).rejects.toThrow(
      /can no longer be edited/,
    );
    await age(userReport, 21);
    await expect(edit("user", userReport, null, "Late.")).rejects.toThrow(
      /can no longer be edited/,
    );
    expect((await row(guestReport)).message).toBe("Edited text.");
    expect((await row(userReport)).message).toBe("Mine.");
  });

  it("a wrong key, or another device (no key), can't edit", async () => {
    await age(guestReport, 5);
    for (const [who, k] of [
      ["guest", "b".repeat(64)],
      ["guest", null],
      ["other", null],
    ])
      await expect(edit(who, guestReport, k)).rejects.toThrow(
        new RegExp(`only edit reports you sent`),
      ).catch((e) => fail(`${who} with key ${k}: ${e.message}`));
  });

  it("a signed-in sender edits their own; nobody else can, admins included", async () => {
    await age(userReport, 10);
    await edit("user", userReport, null, "Mine, edited.");
    expect((await row(userReport)).message).toBe("Mine, edited.");
    await expect(edit("other", userReport, null)).rejects.toThrow(
      /only edit reports you sent/,
    );
    await expect(edit("admin", userReport, null)).rejects.toThrow(
      /only edit reports you sent/,
    );
    await expect(edit("guest", userReport, key)).rejects.toThrow(
      /only edit reports you sent/,
    );
  });

  it("nobody changes the status by editing; an opened report is unread again", async () => {
    // Senders can't set the status directly.
    const direct = await as(
      "user",
      "update public.feedback set status = 'archived' where id = $1 returning 1",
      [userReport],
    );
    expect(direct.rows).toHaveLength(0);
    await expect(
      as("user", "update public.feedback set message = 'x' where id = $1", [
        userReport,
      ]),
    ).rejects.toThrow(/permission denied/);
    // An admin opens it; the sender's edit makes it unread again.
    await as("admin", "update public.feedback set status = 'read' where id = $1", [
      userReport,
    ]);
    await edit("user", userReport, null, "Edited again.");
    expect(await row(userReport)).toMatchObject({ status: "new", edited: true });
    // Archived stays archived.
    await as("admin", "update public.feedback set status = 'archived' where id = $1", [
      userReport,
    ]);
    await edit("user", userReport, null, "Once more.");
    expect((await row(userReport)).status).toBe("archived");
    // Admins can't edit or delete the report.
    await expect(
      as("admin", "update public.feedback set message = 'x' where id = $1", [
        userReport,
      ]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as("admin", "delete from public.feedback where id = $1", [userReport]),
    ).rejects.toThrow(/permission denied/);
  });

  it("photos: only into that report's folder, only within 20 minutes", async () => {
    await age(guestReport, 5);
    await as(
      "guest",
      "insert into storage.objects (bucket_id, name) values ('feedback-photos', $1)",
      [`${guestReport}/0.jpg`],
    );
    await edit("guest", guestReport, key, "With a photo.", [`${guestReport}/0.jpg`]);
    expect((await row(guestReport)).photo_paths).toEqual([`${guestReport}/0.jpg`]);
    // A photo that was never uploaded can't be listed.
    await expect(
      edit("guest", guestReport, key, "x", [`${guestReport}/5.jpg`]),
    ).rejects.toThrow(/photo is missing/);
    // Photos in another report's folder fail the table check.
    await expect(
      edit("guest", guestReport, key, "x", [`${userReport}/0.jpg`]),
    ).rejects.toThrow(/feedback_photo_paths_ok|photo is missing/);
    // Someone else's signed-in report: no uploads into its folder.
    await age(userReport, 5);
    await expect(
      as(
        "other",
        "insert into storage.objects (bucket_id, name) values ('feedback-photos', $1)",
        [`${userReport}/1.jpg`],
      ),
    ).rejects.toThrow(/row-level security/);
    // After 20 minutes: no more uploads.
    await age(guestReport, 21);
    await expect(
      as(
        "guest",
        "insert into storage.objects (bucket_id, name) values ('feedback-photos', $1)",
        [`${guestReport}/1.jpg`],
      ),
    ).rejects.toThrow(/row-level security/);
  });
});

/** Moves past the 10-minute wait (the last change was 11 minutes ago). */
const cool = async () => {
  await owner("update public.official_versions set created_at = created_at - interval '11 minutes' where not is_original and created_at > now() - interval '11 minutes'");
  await owner("update public.official_switches set switched_at = switched_at - interval '11 minutes' where switched_at > now() - interval '11 minutes'");
  await owner("update public.official_road_changes set published_at = published_at - interval '11 minutes' where published_at > now() - interval '11 minutes'");
  await owner("update public.official_road_changes set removed_at = removed_at - interval '11 minutes' where removed_at > now() - interval '11 minutes'");
};
const setOfficial = async (who, id, reason = "Testing a switch") => {
  await cool();
  return as(who, "select public.set_official_version($1, $2)", [id, reason]);
};

describe("official data", () => {
  const original = "00000000-0000-4000-8000-00000000f026";
  const v1 = "22222222-2222-4222-8222-222222222222";
  const v2 = "33333333-3333-4333-8333-333333333333";
  const upload = (who, name) =>
    as(who, "insert into storage.objects (bucket_id, name) values ('official-data', $1)", [name]);
  const publish = async (who, id, files, reason = "FY27 counts checked") => {
    await cool();
    return as(who, "select public.publish_official_version($1, $2, $3, $4, $5) as id", [
      id,
      "FY2027 counts",
      { segments: 383 },
      files,
      reason,
    ]);
  };
  const current = async (who = "guest") =>
    (await as(who, "select id, label from public.official_versions where is_current")).rows;

  it("starts on the original FY26 data, which everyone can read", async () => {
    expect(await current("guest")).toEqual([{ id: original, label: "Original FY26 data" }]);
    expect(await current("user")).toEqual([{ id: original, label: "Original FY26 data" }]);
  });

  it("a non-admin can't publish, change the current version or write the table, even directly", async () => {
    await expect(upload("user", `${v1}/dataset.json`)).rejects.toThrow(/row-level security/);
    await expect(upload("guest", `${v1}/dataset.json`)).rejects.toThrow(/row-level security|permission denied/);
    await expect(publish("user", v1, [`${v1}/dataset.json`])).rejects.toThrow(/Only City admins can publish/);
    await expect(publish("guest", v1, [`${v1}/dataset.json`])).rejects.toThrow(/permission denied/);
    await expect(setOfficial("user", original)).rejects.toThrow(
      /Only City admins can change the official version/,
    );
    await expect(
      as("user", "insert into public.official_versions (label, is_current) values ('x', true)"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as("admin", "update public.official_versions set is_current = false"),
    ).rejects.toThrow(/permission denied/);
    expect(await current()).toEqual([{ id: original, label: "Original FY26 data" }]);
  });

  it("publishing with a missing file changes nothing", async () => {
    await upload("admin", `${v1}/dataset.json`);
    await expect(publish("admin", v1, [`${v1}/dataset.json`, `${v1}/landing.json`])).rejects.toThrow(
      /A file is missing/,
    );
    await expect(publish("admin", v1, [`${v2}/dataset.json`])).rejects.toThrow(/version's folder/);
    expect(await current()).toEqual([{ id: original, label: "Original FY26 data" }]);
    expect((await owner("select count(*)::int as n from public.official_versions")).rows[0].n).toBe(1);
  });

  it("an admin publishes in one step; guests then read only the new version's files", async () => {
    await upload("admin", `${v1}/landing.json`);
    await publish("admin", v1, [`${v1}/dataset.json`, `${v1}/landing.json`]);
    expect(await current("guest")).toEqual([{ id: v1, label: "FY2027 counts" }]);
    const row = (await owner("select created_by_name, is_original from public.official_versions where id = $1", [v1])).rows[0];
    expect(row).toEqual({ created_by_name: "admin", is_original: false });
    // Guests see only the current row; admins see the history.
    expect((await as("guest", "select count(*)::int as n from public.official_versions")).rows[0].n).toBe(1);
    expect((await as("admin", "select count(*)::int as n from public.official_versions")).rows[0].n).toBe(2);
    // Files: the current folder only, for guests.
    await upload("admin", `${v2}/dataset.json`);
    const visible = async (who) =>
      (await as(who, "select name from storage.objects where bucket_id = 'official-data' order by name")).rows.map((r) => r.name);
    expect(await visible("guest")).toEqual([`${v1}/dataset.json`, `${v1}/landing.json`]);
    expect(await visible("admin")).toEqual([`${v1}/dataset.json`, `${v1}/landing.json`, `${v2}/dataset.json`]);
    // A published folder can't get new files or lose any.
    await expect(upload("admin", `${v1}/extra.json`)).rejects.toThrow(/row-level security/);
    const removed = await as("admin", "delete from storage.objects where name = $1 returning 1", [`${v1}/dataset.json`]);
    expect(removed.rows).toHaveLength(0);
    // An unpublished folder (a failed finalize) can be cleaned up.
    const cleaned = await as("admin", "delete from storage.objects where name = $1 returning 1", [`${v2}/dataset.json`]);
    expect(cleaned.rows).toHaveLength(1);
  });

  it("an admin makes an earlier version official again, and the original always stays", async () => {
    await setOfficial("admin", original);
    expect(await current()).toEqual([{ id: original, label: "Original FY26 data" }]);
    await setOfficial("admin", v1);
    expect(await current()).toEqual([{ id: v1, label: "FY2027 counts" }]);
    await expect(as("admin", "delete from public.official_versions where id = $1", [original])).rejects.toThrow(
      /permission denied/,
    );
    expect((await owner("select count(*)::int as n from public.official_versions where is_current")).rows[0].n).toBe(1);
  });
});

describe("official changes: 10-minute wait and a reason", () => {
  const original = "00000000-0000-4000-8000-00000000f026";
  const v1 = "22222222-2222-4222-8222-222222222222";
  const v3 = "55555555-5555-4555-8555-555555555555";
  const adminB = "00000000-0000-4000-8000-0000000000b9";
  const current = async () =>
    (await owner("select id from public.official_versions where is_current")).rows.map((r) => r.id);

  it("needs a reason, saved with the switch", async () => {
    await cool();
    const target = (await current())[0] === v1 ? original : v1;
    await expect(as("admin", "select public.set_official_version($1, $2)", [target, "  "])).rejects.toThrow(/short reason/);
    await expect(as("admin", "select public.set_official_version($1, $2)", [target, null])).rejects.toThrow(/short reason/);
    await expect(as("admin", "select public.set_official_version($1, $2)", [target, "x".repeat(201)])).rejects.toThrow(/under 200/);
    await as("admin", "select public.set_official_version($1, $2)", [target, "  Reverting a mistake  "]);
    const last = (await owner("select reason from public.official_switches order by id desc limit 1")).rows[0];
    expect(last.reason).toBe("Reverting a mistake");
  });

  it("blocks another switch or finalize for 10 minutes, for every admin, with who and when", async () => {
    // Another admin, signed in separately.
    await owner("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'b9@example.test', $2) on conflict do nothing", [adminB, { username: "admin_b" }]);
    await owner("update public.profiles set role = 'admin' where user_id = $1", [adminB]);
    const back = (await current())[0] === v1 ? original : v1;
    let err;
    try {
      await asUser(adminB, "select public.set_official_version($1, $2)", [back, "Too soon"]);
    } catch (e) {
      err = String(e.message);
    }
    expect(err).toMatch(/^cooldown:admin\|\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\|(10|9)$/);
    // Finalize is blocked the same way, before anything is written.
    await as("admin", "insert into storage.objects (bucket_id, name) values ('official-data', $1)", [`${v3}/dataset.json`]);
    await expect(
      asUser(adminB, "select public.publish_official_version($1, $2, $3, $4, $5)", [v3, "FY2028 counts", {}, [`${v3}/dataset.json`], "FY28 counts checked"]),
    ).rejects.toThrow(/^cooldown:admin\|/);
    expect((await owner("select count(*)::int as n from public.official_versions where id = $1", [v3])).rows[0].n).toBe(0);
    // After 10 minutes it's allowed again, and the finalize keeps its reason.
    await cool();
    await asUser(adminB, "select public.publish_official_version($1, $2, $3, $4, $5)", [v3, "FY2028 counts", {}, [`${v3}/dataset.json`], "FY28 counts checked"]);
    expect((await owner("select reason, created_by_name from public.official_versions where id = $1", [v3])).rows[0]).toEqual({ reason: "FY28 counts checked", created_by_name: "admin_b" });
    // And now the first admin has to wait, naming admin_b.
    await setOfficial("admin", original);
    await expect(as("admin", "select public.set_official_version($1, $2)", [v3, "Too soon"])).rejects.toThrow(/^cooldown:admin\|/);
    // The old calls without a reason are gone.
    await expect(as("admin", "select public.set_official_version($1)", [v1])).rejects.toThrow(/does not exist/);
    await expect(as("admin", "select public.publish_official_version($1, $2, $3, $4)", [v3, "x", {}, []])).rejects.toThrow(/does not exist/);
    // The helpers can't be called directly.
    await expect(as("admin", "select public.official_check_cooldown()")).rejects.toThrow(/permission denied/);
    // Back to the original for the presentation.
    if ((await current())[0] !== original) await setOfficial("admin", original);
  });

  it("the migration runs again without errors", async () => {
    await db.exec("reset role");
    await db.exec(readFileSync(join(root, "supabase/migrations/20261206_official_cooldown.sql"), "utf8"));
    expect((await owner("select count(*)::int as n from public.official_versions")).rows[0].n).toBeGreaterThan(1);
  });
});

describe("admin inbox state (each admin's own inbox)", () => {
  const m1 = "44444444-4444-4444-8444-444444444441";
  const m2 = "44444444-4444-4444-8444-444444444442";
  const m3 = "44444444-4444-4444-8444-444444444443";
  const adminB = "00000000-0000-4000-8000-0000000000b2";
  const adminC = "00000000-0000-4000-8000-0000000000c3";
  /** The inbox as one admin sees it: every message with their own state. */
  const inbox = async (who) =>
    (
      await as(
        who,
        `select f.id,
                s.read_at is not null as read,
                coalesce(s.archived, false) as archived,
                s.deleted_at is not null as deleted
           from public.feedback f
           left join public.feedback_admin_state s
             on s.feedback_id = f.id and s.admin_id = auth.uid()
          where f.id in ($1, $2, $3)
          order by f.id`,
        [m1, m2, m3],
      )
    ).rows;

  it("every admin sees every message; one admin's read, archive and delete don't touch another's", async () => {
    ids.adminB = adminB;
    await owner("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
      adminB, "b@example.test", { username: "adminb" },
    ]);
    await owner("update public.profiles set role = 'admin' where user_id = $1", [adminB]);
    for (const [id, when] of [[m1, "2026-11-01"], [m2, "2026-11-15"], [m3, "2026-12-01"]])
      await owner(
        "insert into public.feedback (id, created_at, category, message) values ($1, $2, 'road', 'Sample')",
        [id, when],
      );
    // Admin A reads m1, archives m2 and deletes m3 (their inbox only).
    await as(
      "admin",
      `insert into public.feedback_admin_state (feedback_id, admin_id, read_at, archived, deleted_at)
       values ($1, auth.uid(), now(), false, null), ($2, auth.uid(), now(), true, null), ($3, auth.uid(), null, false, now())`,
      [m1, m2, m3],
    );
    expect(await inbox("admin")).toEqual([
      { id: m1, read: true, archived: false, deleted: false },
      { id: m2, read: true, archived: true, deleted: false },
      { id: m3, read: false, archived: false, deleted: true },
    ]);
    // Admin B still has all three, unread and in the inbox.
    expect(await inbox("adminB")).toEqual([
      { id: m1, read: false, archived: false, deleted: false },
      { id: m2, read: false, archived: false, deleted: false },
      { id: m3, read: false, archived: false, deleted: false },
    ]);
    // The shared message is untouched.
    expect((await owner("select count(*)::int as n from public.feedback where id in ($1, $2, $3)", [m1, m2, m3])).rows[0].n).toBe(3);
  });

  it("an admin can't see, add or change another admin's state", async () => {
    expect((await as("adminB", "select * from public.feedback_admin_state")).rows).toHaveLength(0);
    await expect(
      as("adminB", "insert into public.feedback_admin_state (feedback_id, admin_id, archived) values ($1, $2, true)", [m1, ids.admin]),
    ).rejects.toThrow(/row-level security/);
    const changed = await as("adminB", "update public.feedback_admin_state set archived = true where admin_id = $1 returning 1", [ids.admin]);
    expect(changed.rows).toHaveLength(0);
    const removed = await as("adminB", "delete from public.feedback_admin_state where admin_id = $1 returning 1", [ids.admin]);
    expect(removed.rows).toHaveLength(0);
    expect((await owner("select count(*)::int as n from public.feedback_admin_state where admin_id = $1", [ids.admin])).rows[0].n).toBe(3);
  });

  it("restore, undo and empty-deleted change only the admin's own rows; messages are never deleted", async () => {
    await as("admin", "update public.feedback_admin_state set deleted_at = null where feedback_id = $1 and admin_id = auth.uid()", [m3]);
    expect((await inbox("admin"))[2]).toEqual({ id: m3, read: false, archived: false, deleted: false });
    await as("admin", "update public.feedback_admin_state set deleted_at = now(), purged_at = now() where feedback_id = $1 and admin_id = auth.uid()", [m3]);
    // Admins can't delete the shared message, from either role.
    for (const who of ["admin", "adminB"]) {
      const gone = await as(who, "delete from public.feedback where id = $1 returning 1", [m3]).catch(() => ({ rows: [] }));
      expect(gone.rows).toHaveLength(0);
    }
    expect((await owner("select count(*)::int as n from public.feedback where id = $1", [m3])).rows[0].n).toBe(1);
  });

  it("an admin created later sees every past message, all unread", async () => {
    ids.adminC = adminC;
    await owner("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
      adminC, "c@example.test", { username: "adminc" },
    ]);
    await owner("update public.profiles set role = 'admin' where user_id = $1", [adminC]);
    expect(await inbox("adminC")).toEqual([
      { id: m1, read: false, archived: false, deleted: false },
      { id: m2, read: false, archived: false, deleted: false },
      { id: m3, read: false, archived: false, deleted: false },
    ]);
    const all = (await as("adminC", "select count(*)::int as n from public.feedback")).rows[0].n;
    const total = (await owner("select count(*)::int as n from public.feedback")).rows[0].n;
    expect(all).toBe(total);
  });

  it("a regular account and a guest can't see or write the state table", async () => {
    expect((await as("user", "select * from public.feedback_admin_state")).rows).toHaveLength(0);
    await expect(
      as("user", "insert into public.feedback_admin_state (feedback_id, admin_id, archived) values ($1, auth.uid(), true)", [m1]),
    ).rejects.toThrow(/row-level security/);
    await expect(as("guest", "select * from public.feedback_admin_state")).rejects.toThrow(/permission denied/);
    await expect(
      as("guest", "insert into public.feedback_admin_state (feedback_id, admin_id) values ($1, $2)", [m1, ids.admin]),
    ).rejects.toThrow(/permission denied/);
    // And a regular account still can't read the inbox itself.
    expect((await as("user", "select id from public.feedback where id in ($1, $2, $3)", [m1, m2, m3])).rows).toHaveLength(0);
  });

  it("the migration runs again without errors", async () => {
    await db.exec("reset role");
    await db.exec(readFileSync(join(root, "supabase/migrations/20261204_admin_inbox_state.sql"), "utf8"));
    expect((await owner("select count(*)::int as n from public.feedback_admin_state")).rows[0].n).toBe(3);
  });
});

describe("official switches (revert)", () => {
  const original = "00000000-0000-4000-8000-00000000f026";
  const v1 = "22222222-2222-4222-8222-222222222222";
  const current = async () =>
    (await owner("select id from public.official_versions where is_current")).rows.map((r) => r.id);
  const log = async () =>
    (
      await owner(
        "select switched_by_name, from_label, to_label, is_revert_to_original from public.official_switches order by id",
      )
    ).rows;

  it("reverting to the original records who did it and when; nothing is deleted; the newer version can come back", async () => {
    await owner("delete from public.official_switches");
    // FY2027 (v1) is official; revert everyone to the original FY26 data.
    if ((await current())[0] !== v1) await setOfficial("admin", v1);
    await owner("delete from public.official_switches");
    const versions = (await owner("select count(*)::int as n from public.official_versions")).rows[0].n;
    await setOfficial("admin", original);
    expect(await current()).toEqual([original]);
    expect(await log()).toEqual([
      { switched_by_name: "admin", from_label: "FY2027 counts", to_label: "Original FY26 data", is_revert_to_original: true },
    ]);
    const when = (await owner("select switched_at from public.official_switches")).rows[0].switched_at;
    if (!when) throw new Error("no time recorded");
    // Nothing deleted: FY2027 is still listed and can be made official again.
    expect((await owner("select count(*)::int as n from public.official_versions")).rows[0].n).toBe(versions);
    await setOfficial("admin", v1);
    expect(await current()).toEqual([v1]);
    expect((await log()).map((r) => r.to_label)).toEqual(["Original FY26 data", "FY2027 counts"]);
    // Back to FY26 for the presentation.
    await setOfficial("admin", original);
    expect(await current()).toEqual([original]);
  });

  it("switching to the version that's already official changes nothing", async () => {
    const before = (await log()).length;
    await expect(setOfficial("admin", original)).rejects.toThrow(/already the official/);
    expect(await current()).toEqual([original]);
    expect((await log()).length).toBe(before);
  });

  it("a regular account and a guest can't switch versions or read who switched", async () => {
    await expect(setOfficial("user", v1)).rejects.toThrow(/Only City admins/);
    await expect(setOfficial("guest", v1)).rejects.toThrow(/permission denied/);
    expect(await current()).toEqual([original]);
    expect((await as("user", "select * from public.official_switches")).rows).toHaveLength(0);
    await expect(as("guest", "select * from public.official_switches")).rejects.toThrow(/permission denied/);
    await expect(
      as("admin", "insert into public.official_switches (to_version_id, to_label) values ($1, 'x')", [v1]),
    ).rejects.toThrow(/permission denied/);
    expect((await as("admin", "select count(*)::int as n from public.official_switches")).rows[0].n).toBe((await log()).length);
  });
});

describe("import reports", () => {
  const rid = "22222222-2222-4222-8222-222222222222";
  const add = (who, id = rid, extra = "") =>
    as(
      who,
      `insert into public.import_reports (id, file_name, kind, summary, report, created_by_name${extra ? ", created_by" : ""})
       values ($1, 'ACOG FY27.xlsx', 'counts', '{"rows": 3}', '{"used": []}', 'someone else'${extra ? `, '${extra}'` : ""})`,
      [id],
    );
  it("an admin saves a report; the name and author are set by the server", async () => {
    await add("admin");
    const row = (await as("admin", "select created_by, created_by_name, file_name from public.import_reports where id = $1", [rid])).rows[0];
    expect(row).toEqual({ created_by: ids.admin, created_by_name: "admin", file_name: "ACOG FY27.xlsx" });
  });
  it("an admin can't save a report as someone else", async () => {
    const id = "22222222-2222-4222-8222-222222222223";
    await add("admin", id, ids.other);
    expect((await as("admin", "select created_by from public.import_reports where id = $1", [id])).rows[0].created_by).toBe(ids.admin);
    await as("admin", "delete from public.import_reports where id = $1", [id]);
  });
  it("regular accounts and guests can't read, add, change or delete reports", async () => {
    expect((await as("user", "select * from public.import_reports")).rows).toHaveLength(0);
    await expect(add("user", "22222222-2222-4222-8222-222222222224")).rejects.toThrow(/row-level security|permission denied/);
    await expect(as("guest", "select * from public.import_reports")).rejects.toThrow(/permission denied/);
    await expect(add("guest", "22222222-2222-4222-8222-222222222225")).rejects.toThrow(/permission denied/);
    await as("user", "delete from public.import_reports where id = $1", [rid]);
    expect((await owner("select count(*)::int as n from public.import_reports where id = $1", [rid])).rows[0].n).toBe(1);
    await expect(as("admin", "update public.import_reports set file_name = 'x' where id = $1", [rid])).rejects.toThrow(/permission denied/);
  });
  it("the migration runs twice", async () => {
    await db.exec(readFileSync(join(root, "supabase/migrations/20261207_import_reports.sql"), "utf8"));
    expect((await as("admin", "select count(*)::int as n from public.import_reports")).rows[0].n).toBe(1);
  });
  it("an admin can delete a report", async () => {
    await as("admin", "delete from public.import_reports where id = $1", [rid]);
    expect((await owner("select count(*)::int as n from public.import_reports")).rows[0].n).toBe(0);
  });
});

describe("official road changes", () => {
  const publish = (who, seg, type, lanes, reason = "Construction checked") =>
    as(who, "select public.publish_road_change($1, $2, $3, $4, $5, $6, $7) as id", [
      seg, type, lanes, "Construction – 2 lanes closed", "2027-03-01", "2027-09-30", reason,
    ]);
  it("only admins publish; everyone (guests too) reads; nobody writes the table", async () => {
    // An earlier check re-runs 20261206, which puts back its older wait
    // function; run this file again after it, as in Supabase.
    await db.exec("reset role");
    await db.exec(readFileSync(join(root, "supabase/migrations/20261208_official_road_changes.sql"), "utf8"));
    await cool();
    await expect(publish("user", "LINDSEY ST | 03", "2-lane arterial", null)).rejects.toThrow(/Only City admins/);
    await expect(publish("guest", "LINDSEY ST | 03", "2-lane arterial", null)).rejects.toThrow(/permission denied/);
    const id = (await publish("admin", "LINDSEY ST | 03", "2-lane arterial", null)).rows[0].id;
    for (const who of ["guest", "user", "admin"]) {
      const rows = (await as(who, "select segment_id, road_type, reason, published_by_name from public.official_road_changes where removed_at is null")).rows;
      expect(rows).toEqual([{ segment_id: "LINDSEY ST | 03", road_type: "2-lane arterial", reason: "Construction checked", published_by_name: "admin" }]);
    }
    for (const who of ["user", "admin", "guest"]) {
      await expect(as(who, "insert into public.official_road_changes (segment_id, road_type, reason) values ('X', '2-lane arterial', 'abc')")).rejects.toThrow(/permission denied/);
      await expect(as(who, "update public.official_road_changes set road_type = '5-lane arterial'")).rejects.toThrow(/permission denied/);
      await expect(as(who, "delete from public.official_road_changes")).rejects.toThrow(/permission denied/);
    }
    await expect(as("user", "select public.remove_official_road_change($1, $2)", [id, "Not mine"])).rejects.toThrow(/Only City admins/);
  });
  it("needs a reason, shares the 10-minute wait with finalize and switches, and keeps history", async () => {
    await cool();
    await expect(publish("admin", "MAIN ST | 01", "2-lane arterial", null, "x")).rejects.toThrow(/short reason/);
    await publish("admin", "MAIN ST | 01", "one-way per lane", 2);
    // A road change starts the wait for every official change.
    await expect(publish("admin", "MAIN ST | 02", "2-lane arterial", null)).rejects.toThrow(/^cooldown:admin\|/);
    const anyVersion = (await owner("select id from public.official_versions limit 1")).rows[0]?.id;
    if (anyVersion) await expect(as("admin", "select public.set_official_version($1, $2)", [anyVersion, "Too soon"])).rejects.toThrow(/cooldown:|already the official/);
    await cool();
    const id = (await owner("select id from public.official_road_changes where segment_id = 'MAIN ST | 01' and removed_at is null")).rows[0].id;
    await as("admin", "select public.remove_official_road_change($1, $2)", [id, "Construction finished"]);
    const row = (await owner("select removed_by_name, remove_reason, lanes from public.official_road_changes where id = $1", [id])).rows[0];
    expect(row).toEqual({ removed_by_name: "admin", remove_reason: "Construction finished", lanes: 2 });
    // Still there as history; no longer active.
    expect((await as("guest", "select count(*)::int as n from public.official_road_changes where segment_id = 'MAIN ST | 01' and removed_at is null")).rows[0].n).toBe(0);
    await cool();
    // A new change on the same segment replaces the old one (one active per segment).
    await publish("admin", "LINDSEY ST | 03", "4-lane arterial, divided", null, "Reopened with 4 lanes");
    expect((await owner("select count(*)::int as n from public.official_road_changes where segment_id = 'LINDSEY ST | 03' and removed_at is null")).rows[0].n).toBe(1);
    expect((await owner("select count(*)::int as n from public.official_road_changes where segment_id = 'LINDSEY ST | 03'")).rows[0].n).toBe(2);
    await cool();
  });
  it("the migration runs again without errors", async () => {
    await db.exec("reset role");
    await db.exec(readFileSync(join(root, "supabase/migrations/20261208_official_road_changes.sql"), "utf8"));
    expect((await owner("select count(*)::int as n from public.official_road_changes")).rows[0].n).toBeGreaterThan(1);
  });
});

db = new PGlite();
const results = [];
try {
  await db.exec(supabaseStandIn);
  await db.exec(readFileSync(join(root, "supabase/schema.sql"), "utf8"));
  // Every migration, in order (as they're run in Supabase).
  for (const file of readdirSync(join(root, "supabase/migrations")).sort())
    await db.exec(readFileSync(join(root, "supabase/migrations", file), "utf8"));
  for (const [name, id] of Object.entries(ids))
    await owner(
      "insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)",
      [id, `${name}@example.test`, { username: name }],
    );
  await owner("update public.profiles set role = 'admin' where user_id = $1", [ids.admin]);
  for (const c of cases) {
    try {
      await c.fn();
      results.push({ name: c.name, ok: true });
    } catch (e) {
      results.push({ name: c.name, ok: false, error: String(e.message ?? e) });
    }
  }
} catch (e) {
  results.push({ name: "setup", ok: false, error: String(e.message ?? e) });
}
await db.close();
process.stdout.write(JSON.stringify(results));
