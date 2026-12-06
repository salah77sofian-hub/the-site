import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import { Paperclip, X, MessageSquarePlus } from "lucide-react";
import { unzipSync, strFromU8 } from "fflate";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/Logo";
import { getStudyData } from "@/lib/study.functions";
import { pageHead } from "@/lib/page-head";
import { useStudyCopy, attachmentSummary } from "@/lib/study-copy";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { validAttachment } from "@/lib/upload-policy";
import { toast } from "sonner";
const options = queryOptions({ queryKey: ["study-data"], queryFn: () => getStudyData() });
export const Route = createFileRoute("/_authenticated/_approved/assistant")({
  head: () =>
    pageHead("Study assistant", "Private ongoing AI study help with images and documents."),
  loader: ({ context }) => context.queryClient.ensureQueryData(options),
  validateSearch: (s: Record<string, unknown>): { q?: string } => ({
    q: typeof s.q === "string" && s.q.length > 0 && s.q.length <= 600 ? s.q : undefined,
  }),
  component: Assistant,
});
function Assistant() {
  const { data } = useSuspenseQuery(options);
  const { session } = Route.useRouteContext();
  const { q } = Route.useSearch();
  return (
    <Chat
      key={session.userId}
      initial={[]}
      prefill={q}
      enabled={Boolean(data.settings?.ai_enabled) && !data.settings?.ai_pause_reason}
      max={data.settings?.upload_max_mb ?? 10}
    />
  );
}
function Chat({ initial, enabled, max, prefill }: { initial: UIMessage[]; enabled: boolean; max: number; prefill?: string }) {
  const x = useStudyCopy();
  const { locale } = useI18n();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [preparing, setPreparing] = useState(false);
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/public/chat",
        body: () => ({ locale: localeRef.current }),
        headers: async () => {
          const { data } = await supabase.auth.getSession();
          return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
        },
        fetch: async (input, init) => {
          const r = await fetch(input, init);
          if (!r.ok) {
            let message = x.disabled;
            try {
              const body = await r.json();
              message = body.message ?? message;
            } catch {
              message = x.disabled;
            }
            throw new Error(message);
          }
          return r;
        },
      }),
    [x.disabled],
  );
  const { messages, sendMessage, status, stop, error, setMessages } = useChat({
    id: "study",
    messages: initial,
    transport,
    onFinish: () => textarea.current?.focus(),
    onError: (e) => toast.error(e.message),
  });
  const busy = status === "submitted" || status === "streaming";
  const resetServer = () =>
    (supabase as unknown as { rpc: (n: string) => Promise<{ error: unknown }> }).rpc("reset_study_conversation");
  const started = useRef(false);
  // Every visit starts a fresh conversation; older chats are cleared.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void resetServer().then(() => {
      if (prefill && enabled) void sendMessage({ text: prefill });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const newChat = async () => {
    if (busy) stop();
    await resetServer();
    setMessages([]);
    setFiles([]);
    textarea.current?.focus();
  };
  useEffect(() => {
    if (!busy && !preparing) textarea.current?.focus();
  }, [busy, preparing]);
  async function send(text: string) {
    if (!text.trim() && !files.length) return;
    setPreparing(true);
    try {
      let content = text;
      const media = [];
      for (const file of files) {
        if (!validAttachment(file.type, file.size, max)) throw new Error(x.fileError);
        if (file.type === "text/plain") {
          content += `\n[${file.name}]\n${await file.text()}`;
        } else if (file.type.includes("zip")) {
          const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
            filter: (entry) => entry.originalSize <= 100000 && /\.(txt|md|csv)$/i.test(entry.name),
          });
          let total = 0;
          for (const [name, bytes] of Object.entries(entries)) {
            total += bytes.length;
            if (total > 200000) throw new Error(x.fileError);
            content += `\n[${name}]\n${strFromU8(bytes)}`;
          }
          if (total === 0) throw new Error(x.fileError);
        } else {
          const url = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
          media.push({ type: "file" as const, mediaType: file.type, filename: file.name, url });
        }
      }
      if (content.length > 100000) throw new Error(x.fileError);
      await sendMessage({ text: content || x.attach, files: media });
      setFiles([]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : x.fileError);
    } finally {
      setPreparing(false);
      textarea.current?.focus();
    }
  }
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex items-center gap-4">
        <Logo />
        <h1 className="text-2xl font-bold">{x.ai}</h1>
        <Button type="button" variant="outline" size="sm" className="ms-auto" onClick={newChat} disabled={preparing}>
          <MessageSquarePlus className="size-4" />
          محادثة جديدة
        </Button>
      </div>
      <p role="note" className="text-sm text-muted-foreground">
        {x.notice}
      </p>
      {!enabled && <p role="alert">{x.disabled}</p>}
      <Conversation className="h-[55vh] min-h-80">
        <ConversationContent>
          {messages.map((m) => (
            <Message key={m.id} from={m.role}>
              <MessageContent>
                {m.parts.map((p, i) =>
                  p.type === "text" ? (
                    <MessageResponse key={i}>{p.text}</MessageResponse>
                  ) : p.type === "reasoning" ? (
                    <details key={i}>
                      <summary className="text-xs text-muted-foreground">{x.thinking}</summary>
                      <MessageResponse>{p.text}</MessageResponse>
                    </details>
                  ) : p.type === "file" ? (
                    <span key={i} className="text-sm">
                      {p.filename}
                    </span>
                  ) : null,
                )}
              </MessageContent>
            </Message>
          ))}
          {status === "submitted" && <Shimmer>{x.thinking}</Shimmer>}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      {error && (
        <p role="alert" className="break-words text-sm text-destructive">
          {error.message}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{attachmentSummary(locale, max)}</p>
      <input
        ref={fileInput}
        type="file"
        multiple
        className="hidden"
        accept="image/png,image/jpeg,image/webp,application/pdf,text/plain,application/zip,.zip"
        onChange={(e) => {
          const chosen = Array.from(e.target.files ?? []);
          if (chosen.length > 3 || chosen.some((f) => !validAttachment(f.type, f.size, max))) {
            toast.error(x.fileError);
            return;
          }
          setFiles(chosen);
        }}
      />
      {files.map((f, i) => (
        <div key={i} className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate">{f.name}</span>
          <Button
            size="icon"
            variant="ghost"
            aria-label={x.remove}
            onClick={() => setFiles((fs) => fs.filter((_, index) => index !== i))}
          >
            <X />
          </Button>
        </div>
      ))}
      <PromptInput onSubmit={({ text }) => send(text)}>
        <PromptInputTextarea
          ref={textarea}
          autoFocus
          aria-label={x.message}
          placeholder={x.message}
          disabled={!enabled || preparing}
          maxLength={10000}
        />
        <PromptInputFooter>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            title={x.attach}
            aria-label={x.attach}
            onClick={() => fileInput.current?.click()}
            disabled={busy || preparing || !enabled}
          >
            <Paperclip />
          </Button>
          <PromptInputSubmit
            className="ms-auto"
            status={status}
            onStop={stop}
            aria-label={busy ? x.stop : x.send}
            disabled={preparing || !enabled}
          />
        </PromptInputFooter>
      </PromptInput>
    </div>
  );
}
