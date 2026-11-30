// The Chatbot's "Chats" sheet: past chats newest first (title from the first
// question, plus the date), New chat, rename, delete (asks "Delete this
// chat?") and Delete all chats. Guests see "Sign in to save your chats."
import { MessageSquare, Pencil, Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { type ChatRecord, chatDate, useChats } from "../services/chatHistory";
import {
  deleteAllChats,
  deleteChat,
  renameChat,
} from "../services/cloud/chats";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { ConfirmDialog } from "./ConfirmDialog";
import { Sheet } from "./Sheet";
import { Button, Input, nativeLabel, Row, T } from "./ui";

export const guestChatsNote = "Sign in to save your chats.";

export function ChatsSheet({
  visible,
  onClose,
  onOpen,
  onNew,
  error,
  loading = false,
}: {
  visible: boolean;
  onClose: () => void;
  onOpen: (chat: ChatRecord) => void;
  onNew: () => void;
  /** A load error (shown in red, e.g. the table is missing). */
  error?: string;
  loading?: boolean;
}) {
  const c = useTheme();
  const user = useFlow((s) => s.cloudUser);
  const chats = useChats((s) => s.chats);
  const activeId = useChats((s) => s.activeId);
  const [renaming, setRenaming] = useState<{
    id: string;
    value: string;
  } | null>(null);
  const [deleting, setDeleting] = useState<ChatRecord | null>(null);
  const [deletingAll, setDeletingAll] = useState(false);
  const [problem, setProblem] = useState("");
  const run = async (task: () => Promise<void>) => {
    setProblem("");
    try {
      await task();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  };
  const shownError = problem || error;
  return (
    <Sheet title="Chats" visible={visible} onClose={onClose}>
      <Button
        icon={Plus}
        label="New chat"
        onPress={() => {
          onNew();
          onClose();
        }}
      />
      {!user && (
        <T muted size={13}>
          {guestChatsNote} Chats from this visit stay here until you close the
          app.
        </T>
      )}
      {!!shownError && (
        <T
          size={13}
          accessibilityRole="alert"
          style={{ color: c.dangerText, fontFamily: fonts.medium }}
        >
          {shownError}
        </T>
      )}
      {loading && (
        <T muted size={13}>
          Loading your chats…
        </T>
      )}
      {!loading && chats.length === 0 && (
        <T muted size={13}>
          No chats yet. Ask a question to start one.
        </T>
      )}
      <View>
        {chats.map((chat, i) => (
          <View
            key={chat.id}
            style={{
              borderTopWidth: i ? 1 : 0,
              borderColor: c.divider,
              paddingVertical: 6,
            }}
          >
            {renaming?.id === chat.id ? (
              <View style={{ gap: 8, paddingVertical: 6 }}>
                <Input
                  accessibilityLabel="Chat name"
                  value={renaming.value}
                  onChangeText={(value) => setRenaming({ id: chat.id, value })}
                  maxLength={80}
                  autoFocus
                />
                <Row style={{ justifyContent: "flex-start", gap: 8 }}>
                  <Button
                    label="Save"
                    disabled={!renaming.value.trim()}
                    onPress={() =>
                      run(async () => {
                        await renameChat(chat.id, renaming.value);
                        setRenaming(null);
                      })
                    }
                  />
                  <Button
                    outline
                    label="Cancel"
                    onPress={() => setRenaming(null)}
                  />
                </Row>
              </View>
            ) : (
              <Row style={{ gap: 4 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={nativeLabel(
                    `${chat.title}, ${chatDate(chat.updatedAt)}`,
                  )}
                  onPress={() => {
                    onOpen(chat);
                    onClose();
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: 52,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <MessageSquare size={18} color={c.ink} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T
                      size={14}
                      numberOfLines={2}
                      style={{
                        fontFamily:
                          chat.id === activeId ? fonts.bold : fonts.medium,
                      }}
                    >
                      {chat.title}
                    </T>
                    <T muted size={12}>
                      {chatDate(chat.updatedAt)}
                      {chat.id === activeId ? " · Open now" : ""}
                    </T>
                  </View>
                </Pressable>
                <SmallIcon
                  icon={Pencil}
                  label={`Rename ${chat.title}`}
                  onPress={() =>
                    setRenaming({ id: chat.id, value: chat.title })
                  }
                />
                <SmallIcon
                  icon={Trash2}
                  label={`Delete ${chat.title}`}
                  danger
                  onPress={() => setDeleting(chat)}
                />
              </Row>
            )}
          </View>
        ))}
      </View>
      {chats.length > 0 && (
        <Button
          outline
          danger
          icon={Trash2}
          label="Delete all chats"
          onPress={() => setDeletingAll(true)}
        />
      )}
      <ConfirmDialog
        visible={deleting !== null}
        title="Delete this chat?"
        body={
          deleting
            ? `“${deleting.title}” will be deleted${user ? " from your account on every device" : ""}.`
            : ""
        }
        onDismiss={() => setDeleting(null)}
        actions={[
          { label: "Cancel", tone: "cancel", onPress: () => setDeleting(null) },
          {
            label: "Delete",
            tone: "destructive",
            onPress: () => {
              const chat = deleting;
              setDeleting(null);
              if (chat) void run(() => deleteChat(chat.id));
            },
          },
        ]}
      />
      <ConfirmDialog
        visible={deletingAll}
        title="Delete all chats?"
        body={
          user
            ? "Every chat in your account will be deleted on every device. This cannot be undone."
            : "Every chat from this visit will be deleted."
        }
        onDismiss={() => setDeletingAll(false)}
        actions={[
          {
            label: "Cancel",
            tone: "cancel",
            onPress: () => setDeletingAll(false),
          },
          {
            label: "Delete all",
            tone: "destructive",
            onPress: () => {
              setDeletingAll(false);
              void run(deleteAllChats);
            },
          },
        ]}
      />
    </Sheet>
  );
}

function SmallIcon({
  icon: Icon,
  label,
  onPress,
  danger = false,
}: {
  icon: typeof Pencil;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon size={18} color={danger ? c.dangerText : c.muted} />
    </Pressable>
  );
}
