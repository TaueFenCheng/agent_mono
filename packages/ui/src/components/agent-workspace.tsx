"use client";

import * as React from "react";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Textarea } from "./ui/textarea";
import { Attachment, AttachmentInfo, Attachments, AttachmentPreview, AttachmentRemove, type AttachmentData } from "./ui/attachments";
import { cn } from "../lib/utils";

type MessageRole = "user" | "assistant";

export interface AgentWorkspaceMessage {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  attachments?: AttachmentData[];
}

export interface AgentWorkspaceSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: AgentWorkspaceMessage[];
}

export interface AgentWorkspaceSendInput {
  sessionId: string;
  message: string;
  attachments?: AttachmentData[];
  files?: File[];
  provider?: string;
  model?: string;
}

export interface ModelOption {
  id: string;
  name: string;
  provider: string;
  model: string;
}

export interface AgentWorkspaceProps {
  title?: string;
  description?: string;
  placeholder?: string;
  initialPrompt?: string;
  initialSessions?: AgentWorkspaceSession[];
  enableThemeToggle?: boolean;
  modelOptions?: ModelOption[];
  selectedModelId?: string;
  onModelChange?: (modelId: string) => void;
  loadSessions?: () => Promise<AgentWorkspaceSession[]>;
  onSend?: (input: AgentWorkspaceSendInput) => Promise<string>;
  /** 外部消息状态（Vercel AI SDK useChat 驱动） */
  externalMessages?: AgentWorkspaceMessage[];
  externalInput?: string;
  externalLoading?: boolean;
  externalError?: string;
  onExternalInputChange?: (value: string) => void;
  onExternalSend?: (input: string) => Promise<void>;
  onExternalClear?: () => void;
  sidebarContent?: React.ReactNode;
}

function nowIso() {
  return new Date().toISOString();
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createSession(seed?: string): AgentWorkspaceSession {
  return {
    id: newId("thread"),
    title: (seed && seed.trim().slice(0, 24)) || "新会话",
    updatedAt: nowIso(),
    messages: []
  };
}

function AssistantLoadingMessage() {
  return (
    <div className="flex justify-start" aria-live="polite" aria-label="助手正在回复">
      <div className="max-w-[85%] space-y-2 rounded-lg bg-foreground/10 px-3 py-2 text-sm text-foreground">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-foreground/45" />
          <span className="text-foreground/70">正在思考</span>
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-foreground/45 [animation-delay:-0.2s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-foreground/45 [animation-delay:-0.1s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-foreground/45" />
          </span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-foreground/10">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-foreground/35" />
        </div>
      </div>
    </div>
  );
}

function upsertSession(list: AgentWorkspaceSession[], target: AgentWorkspaceSession): AgentWorkspaceSession[] {
  const next = [target, ...list.filter((item) => item.id !== target.id)];
  return next.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function parseMessageContent(text: string): { reasoning: string | null; answer: string } {
  const startTag = "【思考过程】";
  const endTag = "【/思考过程】";

  const startIdx = text.indexOf(startTag);
  if (startIdx === -1) return { reasoning: null, answer: text };

  const contentStart = startIdx + startTag.length;
  const skipNewline = text[contentStart] === "\n" ? 1 : 0;
  const afterStart = contentStart + skipNewline;

  const endIdx = text.indexOf(endTag, afterStart);
  if (endIdx === -1) {
    return { reasoning: text.slice(afterStart), answer: text.slice(0, startIdx) };
  }

  return {
    reasoning: text.slice(afterStart, endIdx).trim(),
    answer: (text.slice(0, startIdx) + text.slice(endIdx + endTag.length)).trim()
  };
}

function ReasoningBlock({ text, isStreaming }: { text: string; isStreaming: boolean }) {
  const [collapsed, setCollapsed] = React.useState(false);

  return (
    <div className="mb-2 overflow-hidden rounded-lg border border-border/40 bg-foreground/5">
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-2 text-xs text-foreground/60 transition-colors hover:text-foreground/80"
        onClick={() => setCollapsed((v) => !v)}
      >
        <svg
          className={cn("h-3 w-3 shrink-0 transition-transform", collapsed && "-rotate-90")}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
        <span>推理过程</span>
        {isStreaming && (
          <span className="flex items-center gap-[1px]">
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-foreground/45 [animation-delay:-0.2s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-foreground/45 [animation-delay:-0.1s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-foreground/45" />
          </span>
        )}
      </button>
      {!collapsed && (
        <div className="border-t border-border/40 px-3 py-2 text-xs leading-relaxed text-foreground/70">
          <span className="whitespace-pre-wrap">{text}</span>
          {isStreaming && <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-foreground/50" />}
        </div>
      )}
    </div>
  );
}

export function AgentWorkspace({
  title = "IntelligentAgent Console",
  description = "左侧会话历史，右侧对话面板",
  placeholder = "输入你的任务，按 Enter 发送（Shift+Enter 换行）",
  initialPrompt = "",
  initialSessions = [],
  enableThemeToggle = true,
  modelOptions = [],
  selectedModelId,
  onModelChange,
  loadSessions,
  onSend,
  externalMessages,
  externalInput,
  externalLoading,
  externalError,
  onExternalInputChange,
  onExternalSend,
  onExternalClear,
  sidebarContent
}: AgentWorkspaceProps) {
  const [sessions, setSessions] = React.useState<AgentWorkspaceSession[]>(initialSessions);
  const [activeSessionId, setActiveSessionId] = React.useState<string>(initialSessions[0]?.id ?? "");
  const [input, setInput] = React.useState(initialPrompt);
  const [composerAttachments, setComposerAttachments] = React.useState<Array<{ id: string; file: File; data: AttachmentData }>>([]);
  const [loading, setLoading] = React.useState(false);
  const [pendingSessionId, setPendingSessionId] = React.useState("");
  const [historyLoading, setHistoryLoading] = React.useState(Boolean(loadSessions));
  const [historyError, setHistoryError] = React.useState("");
  const [error, setError] = React.useState("");
  const [theme, setTheme] = React.useState<"dark" | "light">("dark");
  const [previewAttachment, setPreviewAttachment] = React.useState<AttachmentData | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const composerAttachmentsRef = React.useRef<Array<{ id: string; file: File; data: AttachmentData }>>([]);
  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);

  // 是否使用外部状态（Vercel AI SDK useChat 驱动）
  const useExternal = Boolean(externalMessages);

  const activeSession = sessions.find((item) => item.id === activeSessionId) ?? null;
  const activeMessageCount = activeSession?.messages.length ?? 0;
  const isActiveSessionPending = loading && pendingSessionId === activeSessionId;

  // 外部状态下的统一变量
  const displayMessages = useExternal ? externalMessages! : activeSession?.messages ?? [];
  const displayInput = useExternal ? (externalInput ?? "") : input;
  const displayLoading = useExternal ? (externalLoading ?? false) : loading;
  const displayError = useExternal ? (externalError ?? "") : error;

  React.useEffect(() => {
    composerAttachmentsRef.current = composerAttachments;
  }, [composerAttachments]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem("intelligent-agent-theme");
    const next = saved === "light" ? "light" : "dark";
    setTheme(next);
  }, []);

  React.useEffect(() => {
    if (!loadSessions) return;
    let cancelled = false;

    setHistoryLoading(true);
    setHistoryError("");
    void loadSessions()
      .then((loadedSessions) => {
        if (cancelled) return;
        setSessions(loadedSessions);
        setActiveSessionId((current) => current || loadedSessions[0]?.id || "");
      })
      .catch((err) => {
        if (cancelled) return;
        setHistoryError(err instanceof Error ? err.message : "历史会话加载失败");
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [loadSessions]);

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("intelligent-agent-theme", theme);
    }
  }, [theme]);

  React.useEffect(() => {
    return () => {
      for (const item of composerAttachmentsRef.current) {
        URL.revokeObjectURL(item.data.url);
      }
    };
  }, []);

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [activeSessionId, displayMessages.length, displayLoading]);

  const ensureSession = React.useCallback(
    (seed?: string): AgentWorkspaceSession => {
      if (activeSession) return activeSession;
      const created = createSession(seed);
      setSessions((prev) => upsertSession(prev, created));
      setActiveSessionId(created.id);
      return created;
    },
    [activeSession]
  );

  const appendMessage = React.useCallback((session: AgentWorkspaceSession, message: AgentWorkspaceMessage): AgentWorkspaceSession => {
    return {
      ...session,
      title: session.messages.length === 0 && message.role === "user" ? message.content.slice(0, 24) : session.title,
      updatedAt: message.createdAt,
      messages: [...session.messages, message]
    };
  }, []);

  const runSend = React.useCallback(async () => {
    const message = displayInput.trim();
    if (!message || displayLoading) return;

    // 外部模式：直接调用 onExternalSend
    if (useExternal && onExternalSend) {
      try {
        await onExternalSend(message);
      } catch {
        // error 由 useChat 的 onError 处理
      }
      return;
    }

    // 内部模式：原有逻辑
    if (!onSend) return;
    setError("");
    setLoading(true);

    const session = ensureSession(message);
    const userMessage: AgentWorkspaceMessage = {
      id: newId("user"),
      role: "user",
      content: message,
      createdAt: nowIso(),
      attachments: composerAttachments.map((item) => item.data)
    };

    const pendingSession = appendMessage(session, userMessage);
    setSessions((prev) => upsertSession(prev, pendingSession));
    setPendingSessionId(pendingSession.id);
    setInput("");

    try {
      const selectedModel = modelOptions.find((m) => m.id === selectedModelId);
      const output = await onSend!({
        sessionId: pendingSession.id,
        message,
        attachments: composerAttachments.map((item) => item.data),
        files: composerAttachments.map((item) => item.file),
        provider: selectedModel?.provider,
        model: selectedModel?.model
      });
      const assistantMessage: AgentWorkspaceMessage = {
        id: newId("assistant"),
        role: "assistant",
        content: output,
        createdAt: nowIso()
      };
      const completed = appendMessage(pendingSession, assistantMessage);
      setSessions((prev) => upsertSession(prev, completed));
      setActiveSessionId(completed.id);
      setComposerAttachments([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "unknown error");
      setSessions((prev) => upsertSession(prev, pendingSession));
      setActiveSessionId(pendingSession.id);
    } finally {
      setLoading(false);
      setPendingSessionId("");
    }
  }, [displayInput, displayLoading, useExternal, onExternalSend, onSend, appendMessage, ensureSession, modelOptions, selectedModelId, composerAttachments]);

  const removeSession = React.useCallback((sessionId: string) => {
    setSessions((prev) => {
      const next = prev.filter((item) => item.id !== sessionId);
      setActiveSessionId((current) => (current === sessionId ? (next[0]?.id ?? "") : current));
      return next;
    });
  }, []);

  return (
    <div className="h-full min-h-0 bg-background text-foreground">
      <div className="grid h-full min-h-0 grid-cols-1 gap-3 md:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="flex h-full min-h-0 flex-col overflow-hidden">
          <CardHeader>
            <CardTitle>会话历史</CardTitle>
            <CardDescription>选择历史会话或创建新会话</CardDescription>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
            {sidebarContent ? <div className="max-h-[45%] min-h-0 shrink-0 overflow-hidden">{sidebarContent}</div> : null}
            <Button
              variant="outline"
              onClick={() => {
                const session = createSession();
                setSessions((prev) => upsertSession(prev, session));
                setActiveSessionId(session.id);
              }}
            >
              新建会话
            </Button>
            <div className="agent-scrollbar min-h-0 flex-1 space-y-2 overflow-x-hidden overflow-y-auto pr-1">
              {sessions.length === 0 ? (
                <p className="rounded-md border border-dashed border-border/50 p-3 text-xs text-foreground/60">
                  {historyLoading ? "正在加载历史会话" : "还没有历史会话"}
                </p>
              ) : null}
              {historyError ? (
                <p className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300">
                  {historyError}
                </p>
              ) : null}
              {sessions.map((session) => {
                return (
                  <div
                    key={session.id}
                    className={cn(
                      "flex items-start gap-2 rounded-md border border-border/60 p-2 transition-colors",
                      session.id === activeSessionId
                        ? "bg-foreground/10"
                        : "hover:bg-foreground/5"
                    )}
                  >
                    <button
                      className="min-w-0 flex-1 text-left"
                      onClick={() => setActiveSessionId(session.id)}
                      type="button"
                    >
                      <p className="truncate text-sm font-medium">{session.title || "未命名会话"}</p>
                    </button>
                    <button
                      type="button"
                      aria-label="删除会话"
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-foreground/60 hover:bg-foreground/10 hover:text-foreground"
                      onClick={() => removeSession(session.id)}
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="flex h-full min-h-0 flex-col overflow-hidden">
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle>{title}</CardTitle>
                <CardDescription>{description}</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                {modelOptions.length > 0 ? (
                  <Select
                    value={selectedModelId || modelOptions[0]?.id || ""}
                    onValueChange={(value) => onModelChange?.(value)}
                  >
                    <SelectTrigger className="w-[200px]" aria-label="选择模型">
                      <SelectValue placeholder="选择模型" />
                    </SelectTrigger>
                    <SelectContent>
                      {modelOptions.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
                {enableThemeToggle ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
                    aria-label="切换主题"
                  >
                    {theme === "dark" ? "浅色" : "深色"}
                  </Button>
                ) : null}
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] gap-3 overflow-hidden">
            <div className="agent-scrollbar min-h-0 space-y-3 overflow-y-auto rounded-md border border-border/60 bg-background/40 p-3">
              {displayMessages.length === 0 ? (
                <p className="text-sm text-foreground/60">输入消息开始对话</p>
              ) : null}
              {displayMessages.map((message, idx) => {
                const isLastAssistant = message.role === "assistant" && idx === displayMessages.length - 1;
                const isMsgStreaming = isLastAssistant && displayLoading;

                if (message.role === "assistant") {
                  const { reasoning, answer } = parseMessageContent(message.content);
                  return (
                    <div key={message.id} className="flex justify-start">
                      <div className="max-w-[85%] space-y-2 rounded-lg bg-foreground/10 px-3 py-2 text-sm text-foreground">
                        {message.attachments && message.attachments.length > 0 ? (
                          <Attachments variant="inline">
                            {message.attachments.map((attachment, index) => (
                              <Attachment
                                key={`${message.id}-${index}`}
                                data={attachment}
                                variant="inline"
                                onOpenPreview={() => setPreviewAttachment(attachment)}
                              >
                                <AttachmentPreview />
                                <AttachmentInfo />
                              </Attachment>
                            ))}
                          </Attachments>
                        ) : null}
                        {reasoning ? (
                          <>
                            <ReasoningBlock text={reasoning} isStreaming={isMsgStreaming} />
                            {answer ? (
                              <div className="whitespace-pre-wrap">{answer}</div>
                            ) : (
                              isMsgStreaming && <div className="h-4 w-12 animate-pulse rounded bg-foreground/20" />
                            )}
                          </>
                        ) : (
                          <div className="whitespace-pre-wrap">{message.content}</div>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={message.id} className="flex justify-end">
                    <div className="max-w-[85%] space-y-2 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">
                      {message.attachments && message.attachments.length > 0 ? (
                        <Attachments variant="inline">
                          {message.attachments.map((attachment, index) => (
                            <Attachment
                              key={`${message.id}-${index}`}
                              data={attachment}
                              variant="inline"
                              onOpenPreview={() => setPreviewAttachment(attachment)}
                              className="border-white/30 bg-white/20 text-white"
                            >
                              <AttachmentPreview />
                              <AttachmentInfo />
                            </Attachment>
                          ))}
                        </Attachments>
                      ) : null}
                      <div className="whitespace-pre-wrap">{message.content}</div>
                    </div>
                  </div>
                );
              })}
              {displayLoading && useExternal && displayMessages[displayMessages.length - 1]?.role !== "assistant" ? <AssistantLoadingMessage /> : null}
              {isActiveSessionPending && !useExternal ? <AssistantLoadingMessage /> : null}
              <div ref={messagesEndRef} />
            </div>

            <div className="space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? []);
                  if (files.length === 0) return;
                  setComposerAttachments((prev) => [
                    ...prev,
                    ...files.map((file) => ({
                      id: newId("file"),
                      file,
                      data: {
                        url: URL.createObjectURL(file),
                        filename: file.name,
                        mediaType: file.type,
                        size: file.size
                      }
                    }))
                  ]);
                  event.currentTarget.value = "";
                }}
              />

              {composerAttachments.length > 0 ? (
                <Attachments variant="inline">
                  {composerAttachments.map((item) => (
                    <Attachment
                      key={item.id}
                      data={item.data}
                      variant="inline"
                      onOpenPreview={() => setPreviewAttachment(item.data)}
                      onRemove={() => {
                        if (loading) return;
                        URL.revokeObjectURL(item.data.url);
                        setComposerAttachments((prev) => prev.filter((entry) => entry.id !== item.id));
                      }}
                    >
                      <AttachmentPreview />
                      <AttachmentInfo />
                      <AttachmentRemove />
                    </Attachment>
                  ))}
                </Attachments>
              ) : null}

              <Textarea
                placeholder={placeholder}
                value={displayInput}
                disabled={displayLoading}
                onChange={(event) => {
                  if (useExternal && onExternalInputChange) {
                    onExternalInputChange(event.target.value);
                  } else {
                    setInput(event.target.value);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void runSend();
                  }
                }}
              />
              <div className="flex items-center justify-between gap-2">
                {displayError ? (
                  <p className="text-xs text-red-600 dark:text-red-400">{displayError}</p>
                ) : displayLoading && useExternal ? (
                  <p className="text-xs text-foreground/55">请求处理中，请稍候</p>
                ) : isActiveSessionPending && !useExternal ? (
                  <p className="text-xs text-foreground/55">请求处理中，请稍候</p>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <Button variant="outline" type="button" onClick={() => fileInputRef.current?.click()} disabled={displayLoading}>
                    添加附件
                  </Button>
                  <Button onClick={() => void runSend()} disabled={displayLoading || !displayInput.trim()}>
                    {displayLoading ? "等待回复" : "发送"}
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {previewAttachment ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setPreviewAttachment(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-4xl rounded-lg border border-border/60 bg-card p-4 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">{previewAttachment.filename || previewAttachment.title || "附件预览"}</p>
              <div className="flex items-center gap-2">
                <a
                  href={previewAttachment.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center rounded-md border border-input/70 px-3 text-xs hover:bg-foreground/10"
                >
                  新窗口打开
                </a>
                <button
                  type="button"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-input/70 text-sm hover:bg-foreground/10"
                  onClick={() => setPreviewAttachment(null)}
                  aria-label="关闭预览"
                >
                  ✕
                </button>
              </div>
            </div>

            {previewAttachment.mediaType?.startsWith("image/") ? (
              <img
                src={previewAttachment.url}
                alt={previewAttachment.filename || "attachment preview"}
                className="max-h-[70vh] w-full rounded-md object-contain"
              />
            ) : (
              <div className="rounded-md border border-dashed border-border/55 p-6 text-sm text-foreground/75">
                <p>该附件类型暂不支持内嵌大图预览。</p>
                <p className="mt-1 text-xs text-foreground/60">类型：{previewAttachment.mediaType || "unknown"}</p>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
