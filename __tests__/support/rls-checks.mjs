// Runs the Supabase rules (supabase/schema.sql and the migrations) on PGlite,
// a real Postgres in WebAssembly, and prints one JSON result per check.
// Used by __tests__/supabase-rls.test.ts (jest can't load PGlite itself).
// Requests run as the anon or authenticated role with the caller's user id,
// like PostgREST, so only the policies and triggers stop them.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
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
    // Once sent, the folder is closed: no more uploads into it.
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
    const other = await as("other", "select * from public.feedback");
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

db = new PGlite();
const results = [];
try {
  await db.exec(supabaseStandIn);
  await db.exec(readFileSync(join(root, "supabase/schema.sql"), "utf8"));
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261201_admin_feedback.sql"), "utf8"),
  );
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
