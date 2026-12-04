import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CheckCircleOutlined,
  CustomerServiceOutlined,
  DeleteOutlined,
  DislikeOutlined,
  EditOutlined,
  FileTextOutlined,
  LikeOutlined,
  MessageOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SendOutlined,
  ShoppingCartOutlined,
  StopOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Drawer, Empty, Input, Modal, Popconfirm, Spin } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { attachInfoToLastAssistantMessage, normalizeAdditionalInfo } from './additionalInfo';
import {
  ApiError,
  createChatThread,
  deleteChatThread,
  getChatHistory,
  getShoppingPlan,
  listChatThreads,
  renameChatThread,
  streamChat,
  submitFeedback,
} from './api';
import type { ToolStatus } from './api';
import { formatCategoryLabel } from './categoryLabels';
import { MarkdownMessage } from './MarkdownMessage';
import { navigate } from './navigation';
import { ProductVisual } from './ProductVisual';
import type {
  ActionInterrupt,
  AdditionalInfo,
  AdditionalOrder,
  AdditionalProduct,
  AuthSession,
  KnowledgeSource,
} from './types';
import type { ChatMessage, ChatThread } from './types';

const SUGGESTED_QUESTIONS = [
  '3000 元内推荐一款降噪耳机',
  '帮我对比两款商品',
  '查一下我的订单',
  '耳机保修和退换货政策是什么',
];

const TOOL_LABELS: Record<string, string> = {
  search_products: '搜索商品',
  query_candidate_products: '查询候选商品',
  compare_products: '对比商品',
  save_shopping_plan: '保存购物方案',
  query_product_knowledge: '查询商品资料',
  query_user_orders: '查询订单',
  create_after_sales_ticket: '提交售后申请',
  query_after_sales_progress: '查询售后进度',
};

interface AdvisorPageProps {
  session: AuthSession;
  onBack: () => void;
  onSessionExpired: () => void;
  onCheckout: (target: CheckoutTarget) => void;
}

interface CheckoutTarget {
  productId: string;
  planId: string;
  itemId: string;
}

export function AdvisorPage({ session, onBack, onSessionExpired, onCheckout }: AdvisorPageProps) {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingInterrupt, setPendingInterrupt] = useState<ActionInterrupt | null>(null);
  const [renamingThread, setRenamingThread] = useState<ChatThread | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [rejectReasonOpen, setRejectReasonOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [selectedSource, setSelectedSource] = useState<SelectedSource | null>(null);
  const [planItemStatuses, setPlanItemStatuses] = useState<Record<string, ProductPlanStatus>>({});
  const [toolStatus, setToolStatus] = useState<string | null>(null);
  const [feedbackSent, setFeedbackSent] = useState<Record<string, 'up' | 'down'>>({});
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const planIdsKey = useMemo(
    () => collectPlanIds(messages, pendingInterrupt).join('|'),
    [messages, pendingInterrupt],
  );

  const loadMessages = useCallback(async (threadId: string) => {
    setLoadingMessages(true);
    setError(null);
    try {
      const history = await getChatHistory(threadId);
      setMessages(normalizeHistoryMessages(history.messages));
      setPendingInterrupt(history.interrupt);
    } catch (reason) {
      if (isUnauthorized(reason)) {
        onSessionExpired();
        return;
      }
      setError(reason instanceof Error ? reason.message : '会话历史加载失败');
    } finally {
      setLoadingMessages(false);
    }
  }, [onSessionExpired]);

  const openThread = useCallback(async (threadId: string) => {
    setActiveThreadId(threadId);
    await loadMessages(threadId);
  }, [loadMessages]);

  const createThread = useCallback(async () => {
    const thread = await createChatThread();
    setThreads((current) => [thread, ...current]);
    setActiveThreadId(thread.id);
    setMessages([]);
    setPendingInterrupt(null);
    return thread;
  }, []);

  async function startNewThread() {
    setError(null);
    try {
      await createThread();
    } catch (reason) {
      if (isUnauthorized(reason)) {
        onSessionExpired();
        return;
      }
      setError(reason instanceof Error ? reason.message : '新建会话失败');
    }
  }

  async function renameThread() {
    if (!renamingThread) return;
    const title = renameTitle.trim();
    if (!title) return;
    setError(null);
    try {
      const updated = await renameChatThread(renamingThread.id, title);
      setThreads((current) =>
        current.map((thread) => (thread.id === updated.id ? updated : thread)),
      );
      setRenamingThread(null);
      setRenameTitle('');
    } catch (reason) {
      if (isUnauthorized(reason)) {
        onSessionExpired();
        return;
      }
      setError(reason instanceof Error ? reason.message : '重命名会话失败');
    }
  }

  async function deleteThread(threadId: string) {
    setError(null);
    try {
      await deleteChatThread(threadId);
      const nextThreads = threads.filter((thread) => thread.id !== threadId);
      setThreads(nextThreads);
      if (activeThreadId === threadId) {
        const nextActive = nextThreads[0];
        setActiveThreadId(nextActive?.id ?? null);
        setMessages([]);
        setPendingInterrupt(null);
        if (nextActive) await loadMessages(nextActive.id);
      }
    } catch (reason) {
      if (isUnauthorized(reason)) {
        onSessionExpired();
        return;
      }
      setError(reason instanceof Error ? reason.message : '删除会话失败');
    }
  }

  useEffect(() => {
    let ignore = false;
    async function loadThreads() {
      setLoadingThreads(true);
      setError(null);
      try {
        const loaded = await listChatThreads();
        if (ignore) return;
        if (loaded.length === 0) {
          const thread = await createChatThread();
          if (ignore) return;
          setThreads([thread]);
          setActiveThreadId(thread.id);
          setMessages([]);
          setPendingInterrupt(null);
          return;
        }
        setThreads(loaded);
        setActiveThreadId(loaded[0].id);
        await loadMessages(loaded[0].id);
      } catch (reason) {
        if (!ignore) {
          if (isUnauthorized(reason)) {
            onSessionExpired();
            return;
          }
          setError(reason instanceof Error ? reason.message : '会话加载失败');
        }
      } finally {
        if (!ignore) setLoadingThreads(false);
      }
    }
    void loadThreads();
    return () => {
      ignore = true;
    };
  }, [loadMessages, onSessionExpired]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  useEffect(() => {
    const planIds = planIdsKey ? planIdsKey.split('|') : [];
    if (planIds.length === 0) {
      setPlanItemStatuses({});
      return;
    }

    let ignore = false;
    async function refreshPlanItemStatuses() {
      try {
        const plans = await Promise.all(planIds.map((planId) => getShoppingPlan(planId)));
        if (!ignore) setPlanItemStatuses(mergePlanItemStatuses(plans));
      } catch (reason) {
        if (ignore) return;
        if (isUnauthorized(reason)) {
          onSessionExpired();
        }
      }
    }

    void refreshPlanItemStatuses();
    return () => {
      ignore = true;
    };
  }, [onSessionExpired, planIdsKey]);

  function messageMetaHandler() {
    return (messageId: string) => {
      setMessages((current) => {
        const next = [...current];
        const last = next[next.length - 1];
        if (last?.role === 'assistant') {
          next[next.length - 1] = { ...last, id: messageId };
        }
        return next;
      });
    };
  }

  function toolStatusHandler(status: ToolStatus) {
    const label = TOOL_LABELS[status.tool] ?? '处理';
    setToolStatus(status.status === 'started' ? `正在${label}...` : `${label}完成`);
  }

  async function sendMessageContent(content: string, appendUser = true) {
    const text = content.trim();
    if (!text || sending) return;
    setInput('');
    setSending(true);
    setError(null);
    setPendingInterrupt(null);
    setToolStatus(null);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const threadId = activeThreadId ?? (await createThread()).id;
      setMessages((current) => (
        appendUser
          ? [...current, { role: 'user', content: text }, { role: 'assistant', content: '' }]
          : [...current, { role: 'assistant', content: '' }]
      ));
      await streamChat(threadId, { message: text }, {
        onMessage: appendAssistantChunk,
        onAdditionalInfo: appendAdditionalInfo,
        onMessageMeta: messageMetaHandler(),
        onToolStatus: toolStatusHandler,
        onInterrupt: (interrupt) => {
          setPendingInterrupt(interrupt);
          removeEmptyAssistantMessage();
          setToolStatus(null);
        },
        onError: (message) => {
          removeEmptyAssistantMessage();
          setToolStatus(null);
          void loadMessages(threadId).then(() => setError(message));
        },
      }, controller.signal);
      setThreads((current) =>
        current.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                title: thread.title === '商品咨询' ? text.slice(0, 20) : thread.title,
                updated_at: new Date().toISOString(),
              }
            : thread,
        ),
      );
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') {
        removeEmptyAssistantMessage();
        return;
      }
      if (isUnauthorized(reason)) {
        onSessionExpired();
        return;
      }
      setError(reason instanceof Error ? reason.message : '消息发送失败');
      setMessages((current) => current.filter((item) => item.content !== ''));
    } finally {
      setSending(false);
      setToolStatus(null);
      abortRef.current = null;
    }
  }

  function sendMessage() {
    void sendMessageContent(input);
  }

  function stopGeneration() {
    abortRef.current?.abort();
    setSending(false);
    setToolStatus(null);
    removeEmptyAssistantMessage();
  }

  function retryLastMessage() {
    if (sending) return;
    const lastUser = [...messages].reverse().find((message) => message.role === 'user');
    if (!lastUser) return;
    setMessages((current) => {
      const next = [...current];
      while (next.length && next[next.length - 1].role === 'assistant') next.pop();
      return next;
    });
    setError(null);
    void sendMessageContent(lastUser.content, false);
  }

  async function submitMessageFeedback(message: ChatMessage, rating: 'up' | 'down') {
    if (!activeThreadId || !message.id || feedbackSent[message.id]) return;
    try {
      await submitFeedback({
        thread_id: activeThreadId,
        message_id: message.id,
        rating,
      });
      setFeedbackSent((current) => ({ ...current, [message.id as string]: rating }));
    } catch (reason) {
      if (isUnauthorized(reason)) {
        onSessionExpired();
        return;
      }
      setError(reason instanceof Error ? reason.message : '反馈提交失败');
    }
  }

  async function submitDecision(action: 'approve' | 'reject', reason?: string) {
    if (!activeThreadId || sending) return;
    const isTicket = Boolean(pendingInterrupt?.ticket);
    const decision =
      action === 'approve'
        ? { action: 'approve' }
        : { action: 'reject', reject_reason: reason?.trim() || '用户未填写原因' };
    setPendingInterrupt(null);
    setSending(true);
    setError(null);
    setToolStatus(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setMessages((current) => [
      ...current,
      {
        role: 'user',
        content: `${action === 'approve' ? '确认' : '取消'}${isTicket ? '提交售后申请' : '保存购物方案'}`,
      },
      { role: 'assistant', content: '' },
    ]);
    try {
      await streamChat(activeThreadId, { decision }, {
        onMessage: appendAssistantChunk,
        onAdditionalInfo: appendAdditionalInfo,
        onMessageMeta: messageMetaHandler(),
        onToolStatus: toolStatusHandler,
        onInterrupt: (interrupt) => {
          setPendingInterrupt(interrupt);
          removeEmptyAssistantMessage();
          setToolStatus(null);
        },
        onError: (message) => {
          removeEmptyAssistantMessage();
          setToolStatus(null);
          void loadMessages(activeThreadId).then(() => setError(message));
        },
      }, controller.signal);
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') {
        removeEmptyAssistantMessage();
        return;
      }
      if (isUnauthorized(reason)) {
        onSessionExpired();
        return;
      }
      setError(reason instanceof Error ? reason.message : '操作提交失败');
      removeEmptyAssistantMessage();
    } finally {
      setSending(false);
      setToolStatus(null);
      abortRef.current = null;
    }
  }

  function appendAssistantChunk(chunk: string) {
    setToolStatus(null);
    setMessages((current) => {
      const next = [...current];
      const last = next[next.length - 1];
      if (last?.role === 'assistant') {
        next[next.length - 1] = { ...last, content: last.content + chunk };
      }
      return next;
    });
  }

  function appendAdditionalInfo(raw: unknown) {
    const info = normalizeAdditionalInfo(raw);
    setMessages((current) => attachInfoToLastAssistantMessage(current, info));
  }

  function removeEmptyAssistantMessage() {
    setMessages((current) => {
      const last = current[current.length - 1];
      if (last?.role === 'assistant' && last.content === '') {
        return current.slice(0, -1);
      }
      return current;
    });
  }

  return (
    <div className="advisor-page">
      <header className="advisor-header">
        <div className="brand">
          <span className="brand__mark"><SafetyCertificateOutlined /></span>
          <span className="brand__text">
            <strong>优选智购</strong>
            <small>AI CONCIERGE</small>
          </span>
        </div>
        <span className="advisor-header__meta eyebrow">PERSONAL SHOPPING ASSISTANT</span>
        <div className="advisor-header__actions">
          <Button type="text" onClick={() => navigate('/orders')}>订单</Button>
          <Button type="text" onClick={() => navigate('/after-sales')}>售后</Button>
          <span className="user-chip">
            <UserOutlined />
            {session.user.display_name || session.user.username}
          </span>
          <Button type="text" icon={<ArrowLeftOutlined />} onClick={onBack}>返回商城</Button>
        </div>
      </header>
      <main className="advisor-workspace">
        <aside className="thread-panel">
          <div className="thread-panel__head">
            <span className="eyebrow">CONVERSATIONS</span>
            <span className="thread-count">{threads.length}</span>
          </div>
          <Button className="new-thread-button" block type="primary" icon={<PlusOutlined />} onClick={() => void startNewThread()}>
            新建对话
          </Button>
          <div className="thread-list">
            {loadingThreads ? <Spin /> : null}
            {!loadingThreads && threads.length === 0 ? <Empty description="暂无会话" /> : null}
            {threads.map((thread) => (
              <div
                className={thread.id === activeThreadId ? 'thread-item is-active' : 'thread-item'}
                key={thread.id}
              >
                <button type="button" onClick={() => void openThread(thread.id)}>
                  <MessageOutlined />
                  <span className="thread-text">
                    <strong>{thread.title}</strong>
                    <small>{formatThreadTime(thread.updated_at)}</small>
                  </span>
                </button>
                <div className="thread-actions">
                  <Button
                    type="text"
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => {
                      setRenamingThread(thread);
                      setRenameTitle(thread.title);
                    }}
                  />
                  <Popconfirm
                    title="删除会话"
                    description="删除后会同时清理该会话的历史状态。"
                    okText="删除"
                    cancelText="取消"
                    onConfirm={() => void deleteThread(thread.id)}
                  >
                    <Button type="text" danger size="small" icon={<DeleteOutlined />} />
                  </Popconfirm>
                </div>
              </div>
            ))}
          </div>
        </aside>

        <section className="chat-panel">
          {error ? (
            <Alert
              className="chat-alert"
              type="error"
              showIcon
              message={error}
              action={
                messages.some((message) => message.role === 'user') ? (
                  <Button size="small" icon={<ReloadOutlined />} onClick={retryLastMessage}>
                    重试
                  </Button>
                ) : null
              }
            />
          ) : null}
          <div className="chat-scroll">
            {loadingMessages ? (
              <div className="chat-loading"><Spin /></div>
            ) : messages.length === 0 ? (
              <div className="chat-empty">
                <span className="empty-kicker">AI SHOPPING CONCIERGE</span>
                <CustomerServiceOutlined className="chat-empty__icon" />
                <h1>你好，我是优选智购<br /><em>智能导购。</em></h1>
                <p>告诉我你的预算、使用场景和偏好，我会帮你挑选商品，也可以处理退换货和售后问题。</p>
                <div className="suggested-questions">
                  {SUGGESTED_QUESTIONS.map((question) => (
                    <button
                      className="suggested-question"
                      key={question}
                      type="button"
                      onClick={() => void sendMessageContent(question)}
                    >
                      <span>{question}</span>
                      <ArrowRightOutlined />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message, index) => (
                <div className={`chat-message chat-message--${message.role}`} key={`${message.role}-${index}`}>
                  {message.role === 'assistant' ? <span className="message-avatar">优</span> : null}
                  <div className="message-body">
                    {message.content ? (
                      <MessageContent
                        message={message}
                        onCheckout={onCheckout}
                        planItemStatuses={planItemStatuses}
                        onSourceClick={(source, answerContent) =>
                          setSelectedSource({ source, answerContent })
                        }
                      />
                    ) : '正在整理回复...'}
                    {message.role === 'assistant' && message.id && message.content && !sending ? (
                      <MessageActions
                        rating={feedbackSent[message.id]}
                        onFeedback={(rating) => void submitMessageFeedback(message, rating)}
                      />
                    ) : null}
                  </div>
                </div>
              ))
            )}
            {toolStatus ? (
              <div className="tool-status"><Spin size="small" /> {toolStatus}</div>
            ) : null}
            {pendingInterrupt ? (
              pendingInterrupt.ticket ? (
                <AfterSalesInterruptCard
                  interrupt={pendingInterrupt}
                  loading={sending}
                  onApprove={() => void submitDecision('approve')}
                  onReject={() => {
                    setRejectReason('');
                    setRejectReasonOpen(true);
                  }}
                />
              ) : (
                <PlanInterruptCard
                  interrupt={pendingInterrupt}
                  loading={sending}
                  onApprove={() => void submitDecision('approve')}
                  onReject={() => {
                    setRejectReason('');
                    setRejectReasonOpen(true);
                  }}
                  onCheckout={onCheckout}
                  planItemStatuses={planItemStatuses}
                />
              )
            ) : null}
            <div ref={bottomRef} />
          </div>
          <div className="chat-composer">
            <div className="composer-box">
              <Input.TextArea
                value={input}
                autoSize={{ minRows: 1, maxRows: 4 }}
                placeholder="描述你的需求，例如：3000 元以内，想买一款降噪耳机，主要通勤用"
                disabled={sending}
                onChange={(event) => setInput(event.target.value)}
                onPressEnter={(event) => {
                  if (!event.shiftKey) {
                    event.preventDefault();
                    void sendMessage();
                  }
                }}
              />
              {sending ? (
                <Button className="composer-send" danger icon={<StopOutlined />} onClick={stopGeneration}>
                  停止
                </Button>
              ) : (
                <Button className="composer-send" type="primary" icon={<SendOutlined />} onClick={() => void sendMessage()}>
                  发送
                </Button>
              )}
            </div>
            <p className="composer-note">AI 建议基于商品资料生成，购买前请确认规格与售后政策。</p>
          </div>
        </section>
      </main>
      <Modal
        open={renamingThread !== null}
        title="重命名会话"
        okText="保存"
        cancelText="取消"
        onOk={() => void renameThread()}
        onCancel={() => {
          setRenamingThread(null);
          setRenameTitle('');
        }}
      >
        <Input
          value={renameTitle}
          maxLength={80}
          placeholder="请输入会话名称"
          onChange={(event) => setRenameTitle(event.target.value)}
          onPressEnter={() => void renameThread()}
        />
      </Modal>
      <Modal
        open={rejectReasonOpen}
        title="取消当前操作"
        okText="提交"
        cancelText="返回"
        okButtonProps={{ disabled: !rejectReason.trim() }}
        onOk={() => {
          setRejectReasonOpen(false);
          void submitDecision('reject', rejectReason);
        }}
        onCancel={() => setRejectReasonOpen(false)}
      >
        <Input.TextArea
          value={rejectReason}
          autoSize={{ minRows: 3, maxRows: 5 }}
          maxLength={200}
          showCount
          placeholder="请填写取消原因，例如：预算超了，想换一个更便宜的方案"
          onChange={(event) => setRejectReason(event.target.value)}
        />
      </Modal>
      <Drawer
        open={selectedSource !== null}
        title="商品说明与保修条款"
        width={680}
        onClose={() => setSelectedSource(null)}
      >
        {selectedSource ? (
          <KnowledgeSourceDetail
            answerContent={selectedSource.answerContent}
            source={selectedSource.source}
          />
        ) : null}
      </Drawer>
    </div>
  );
}

interface PlanInterruptCardProps {
  interrupt: ActionInterrupt;
  loading: boolean;
  onApprove: () => void;
  onReject: () => void;
  onCheckout: (target: CheckoutTarget) => void;
  planItemStatuses: Record<string, ProductPlanStatus>;
}

function MessageContent({
  message,
  onCheckout,
  planItemStatuses,
  onSourceClick,
}: {
  message: ChatMessage;
  onCheckout: (target: CheckoutTarget) => void;
  planItemStatuses: Record<string, ProductPlanStatus>;
  onSourceClick: (source: KnowledgeSource, answerContent: string) => void;
}) {
  const sources = extractKnowledgeSources(message.additionalInfo);
  const sourceRefs = buildSourceRefs(message.content, sources);
  const sourceById = new Map(sources.map((source) => [source.source_id, source]));
  return (
    <>
      <MarkdownMessage
        content={message.content}
        sourceRefs={sourceRefs.map((item) => ({ sourceId: item.source.source_id, number: item.number }))}
        onSourceClick={(sourceId) => {
          const source = sourceById.get(sourceId);
          if (source) onSourceClick(source, message.content);
        }}
      />
      {sourceRefs.length ? (
        <div className="source-list">
          <strong>引用来源</strong>
          {sourceRefs.map((item) => (
            <button
              key={item.source.source_id}
              type="button"
              onClick={() => onSourceClick(item.source, message.content)}
            >
              <span>[{item.number}]</span>
              <FileTextOutlined />
              <span>{sourceReferenceLabel(item.source)}</span>
            </button>
          ))}
        </div>
      ) : null}
      <ProductInfoPanel
        info={message.additionalInfo}
        onCheckout={onCheckout}
        planItemStatuses={planItemStatuses}
      />
      <OrderInfoPanel info={message.additionalInfo} />
      <ComparisonPanel info={message.additionalInfo} />
    </>
  );
}

function MessageActions({
  rating,
  onFeedback,
}: {
  rating?: 'up' | 'down';
  onFeedback: (rating: 'up' | 'down') => void;
}) {
  return (
    <div className="message-actions">
      <Button
        size="small"
        type={rating === 'up' ? 'primary' : 'text'}
        icon={<LikeOutlined />}
        disabled={Boolean(rating)}
        onClick={() => onFeedback('up')}
      >
        有帮助
      </Button>
      <Button
        size="small"
        type={rating === 'down' ? 'primary' : 'text'}
        icon={<DislikeOutlined />}
        disabled={Boolean(rating)}
        onClick={() => onFeedback('down')}
      >
        需改进
      </Button>
      {rating ? <span className="feedback-note">感谢反馈</span> : null}
    </div>
  );
}

function ComparisonPanel({ info }: { info: AdditionalInfo[] | undefined }) {
  const groups = (info ?? []).filter(
    (item): item is Extract<AdditionalInfo, { type: 'comparison' }> =>
      item.type === 'comparison',
  );
  if (groups.length === 0) return null;
  return (
    <div className="comparison-panel">
      {groups.map((group, index) => (
        <section key={`${group.comparison.title}-${index}`}>
          <h4>{group.comparison.title}</h4>
          <div className="comparison-table-wrap">
            <table className="comparison-table">
              <thead>
                <tr>
                  <th>对比项</th>
                  {group.comparison.products.map((product) => (
                    <th key={product.product_id}>{product.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>价格</th>
                  {group.comparison.products.map((product) => (
                    <td key={`price-${product.product_id}`}>
                      {product.min_price !== null
                        ? `¥${formatMoney(product.min_price)} 起`
                        : '价格咨询'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th>品牌</th>
                  {group.comparison.products.map((product) => (
                    <td key={`brand-${product.product_id}`}>{product.brand}</td>
                  ))}
                </tr>
                <tr>
                  <th>分类</th>
                  {group.comparison.products.map((product) => (
                    <td key={`category-${product.product_id}`}>
                      {formatCategoryLabel(product.category)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th>适合人群</th>
                  {group.comparison.products.map((product) => (
                    <td key={`target-${product.product_id}`}>
                      {product.target_group || '通用'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th>亮点</th>
                  {group.comparison.products.map((product) => (
                    <td key={`highlights-${product.product_id}`}>
                      {product.highlights.length ? product.highlights.join('、') : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th>保修</th>
                  {group.comparison.products.map((product) => (
                    <td key={`warranty-${product.product_id}`}>
                      {product.warranty || '详见商品说明书'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th>退换货</th>
                  {group.comparison.products.map((product) => (
                    <td key={`return-${product.product_id}`}>
                      {product.return_policy || '详见商品说明书'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

function extractKnowledgeSources(info: AdditionalInfo[] | undefined): KnowledgeSource[] {
  return (info ?? [])
    .filter((item): item is Extract<AdditionalInfo, { type: 'sources' }> =>
      item.type === 'sources',
    )
    .flatMap((item) => item.sources);
}

function buildSourceRefs(content: string, sources: KnowledgeSource[]) {
  return sources
    .map((source) => {
      const index = findSourceIndex(content, source.source_id);
      return index >= 0 ? { source, index } : null;
    })
    .filter((item): item is { source: KnowledgeSource; index: number } => item !== null)
    .sort((left, right) => left.index - right.index)
    .map((item, index) => ({ ...item, number: index + 1 }));
}

function findSourceIndex(content: string, sourceId: string): number {
  const pattern = new RegExp(`\\[?${escapeRegExp(sourceId)}\\]?`);
  return content.search(pattern);
}

function ProductInfoPanel({
  info,
  onCheckout,
  planItemStatuses,
}: {
  info: AdditionalInfo[] | undefined;
  onCheckout: (target: CheckoutTarget) => void;
  planItemStatuses: Record<string, ProductPlanStatus>;
}) {
  const groups = (info ?? []).filter((item): item is Extract<AdditionalInfo, { type: 'products' }> =>
    item.type === 'products',
  );
  if (groups.length === 0) return null;
  return (
    <div className="additional-products">
      {groups.map((group, groupIndex) => (
        <section key={`${group.title}-${groupIndex}`}>
          <h4>{group.title}</h4>
          <div className="additional-product-grid">
            {group.products.map((product, index) => (
              <ProductInfoCard
                product={product}
                key={textOf(product.product_id ?? product.id ?? index)}
                onCheckout={onCheckout}
                planItemStatuses={planItemStatuses}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function ProductInfoCard({
  product,
  onCheckout,
  planItemStatuses,
}: {
  product: AdditionalProduct;
  onCheckout: (target: CheckoutTarget) => void;
  planItemStatuses: Record<string, ProductPlanStatus>;
}) {
  const name = textOf(product.name ?? product.product_name ?? '商品');
  const price = product.unit_price ?? product.min_price;
  const reason = product.recommendation_reason ?? product.reason;
  const status = productPlanStatus(product.status);
  const productId = productIdOf(product);
  const planId = textOf(product.plan_id).trim() || null;
  const itemId = textOf(product.id).trim() || null;
  const showOrderStatus = hasOwn(product, 'status') && hasOwn(product, 'plan_id') && status !== null;
  const displayStatus = showOrderStatus
    ? itemId ? planItemStatuses[itemId] ?? status : status
    : null;
  return (
    <article className="additional-product-card">
      <ProductInfoImage
        imageUrl={product.image_url}
        name={name}
        brand={product.brand}
        category={product.category}
      />
      <div className="additional-product-card__body">
      <div className="additional-product-card__title">
        <strong>{name}</strong>
        {product.category ? <span>{formatCategoryLabel(product.category)}</span> : null}
      </div>
      {product.brand ? <small className="product-brand">{textOf(product.brand)}</small> : null}
      {product.description ? <p>{textOf(product.description)}</p> : null}
      {reason ? <p>{textOf(reason)}</p> : null}
      {Array.isArray(product.highlights) && product.highlights.length ? (
        <ul>
          {product.highlights.slice(0, 3).map((highlight) => (
            <li key={highlight}>{highlight}</li>
          ))}
        </ul>
      ) : null}
      {price ? <small>参考价：¥{textOf(price)}</small> : null}
        {displayStatus ? (
          <ProductStatusAction
            productId={productId}
            planId={planId}
            itemId={itemId}
            status={displayStatus}
            onCheckout={onCheckout}
          />
      ) : null}
      </div>
    </article>
  );
}

function ProductInfoImage({
  imageUrl,
  name,
  brand,
  category,
}: {
  imageUrl?: string | null;
  name: string;
  brand?: string;
  category?: string;
}) {
  return (
    <div className="additional-product-card__image">
      <ProductVisual
        name={name}
        brand={brand}
        category={category}
        imageUrl={imageUrl}
        size="sm"
      />
    </div>
  );
}

function OrderInfoPanel({ info }: { info: AdditionalInfo[] | undefined }) {
  const groups = (info ?? []).filter((item): item is Extract<AdditionalInfo, { type: 'orders' }> =>
    item.type === 'orders',
  );
  if (groups.length === 0) return null;
  return (
    <div className="additional-orders">
      {groups.map((group, groupIndex) => (
        <section key={`${group.title}-${groupIndex}`}>
          <h4>{group.title}</h4>
          <div className="order-card-grid">
            {group.orders.map((order, index) => (
              <OrderInfoCard order={order} key={textOf(order.id ?? order.order_number ?? index)} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function OrderInfoCard({ order }: { order: AdditionalOrder }) {
  const productName = textOf(order.product_name ?? '商品');
  const shipping = (order.shipping_info ?? {}) as Record<string, unknown>;
  const recipient = textOf(shipping.recipient_name);
  const phone = textOf(shipping.phone);
  return (
    <article className="order-card">
      <div className="order-card__top">
        <div>
          <strong>{productName}</strong>
          {order.order_number ? <span>{textOf(order.order_number)}</span> : null}
        </div>
        <em className={`order-status order-status--${textOf(order.status || 'pending_payment')}`}>
          {formatOrderStatus(order.status)}
        </em>
      </div>
      <dl>
        {order.product_brand ? <InfoField label="品牌" value={textOf(order.product_brand)} /> : null}
        {order.product_category ? <InfoField label="分类" value={formatCategoryLabel(order.product_category)} /> : null}
        <InfoField label="数量" value={textOf(order.quantity || 1)} />
        {order.total_amount ? <InfoField label="实付金额" value={`¥${formatMoney(order.total_amount)}`} /> : null}
        {order.created_at ? <InfoField label="下单时间" value={formatDate(order.created_at)} /> : null}
        {order.delivery_method ? (
          <InfoField
            label="配送方式"
            value={order.delivery_method === 'express' ? '加急配送' : '标准配送'}
          />
        ) : null}
        {order.invoice_type ? (
          <InfoField
            label="发票"
            value={
              order.invoice_type === 'personal'
                ? '个人电子普通发票'
                : order.invoice_type === 'company'
                  ? '企业电子普通发票'
                  : '暂不开票'
            }
          />
        ) : null}
        {recipient ? <InfoField label="收货人" value={recipient} /> : null}
        {phone ? <InfoField label="联系电话" value={phone} /> : null}
      </dl>
    </article>
  );
}

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function formatDate(value: unknown): string {
  const text = textOf(value);
  return text ? text.slice(0, 10) : '';
}

function formatMoney(value: unknown): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toLocaleString('zh-CN') : textOf(value);
}

function formatOrderStatus(value: unknown): string {
  switch (textOf(value)) {
    case 'pending_payment':
      return '待支付';
    case 'paid':
      return '已支付';
    case 'shipped':
      return '已发货';
    case 'completed':
      return '已完成';
    case 'cancelled':
      return '已取消';
    default:
      return textOf(value || '未知');
  }
}

interface SelectedSource {
  source: KnowledgeSource;
  answerContent: string;
}

function KnowledgeSourceDetail({
  source,
  answerContent,
}: {
  source: KnowledgeSource;
  answerContent: string;
}) {
  const highlightedBlocks = buildHighlightedBlocks(answerContent, source);
  return (
    <div className="knowledge-source-detail">
      <div className="knowledge-source-header">
        <FileTextOutlined />
        <div>
          <h3>{documentName(source)}</h3>
          <dl>
            {source.section_path ? (
              <div>
                <dt>章节</dt>
                <dd>
                  <SectionPath value={source.section_path} />
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      </div>
      {source.content ? (
        <div className="knowledge-source-content">
          <MarkdownMessage
            content={source.content}
            shouldHighlightBlock={(text) => highlightedBlocks.has(normalizeText(text))}
          />
        </div>
      ) : null}
    </div>
  );
}

function SectionPath({ value }: { value: unknown }) {
  const parts = sectionPathParts(value);
  if (parts.length === 0) return null;
  return (
    <div className="section-path">
      {parts.map((part, index) => (
        <span key={`${part}-${index}`}>{part}</span>
      ))}
    </div>
  );
}

function sourceReferenceLabel(source: KnowledgeSource): string {
  return documentName(source);
}

function documentName(source: KnowledgeSource): string {
  return source.document_name || source.source_id;
}

function sectionPathParts(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => textOf(item).trim()).filter(Boolean);
  }
  return textOf(value)
    .split(/\s*[>/／|]\s*|\s{2,}/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildHighlightedBlocks(answerContent: string, source: KnowledgeSource): Set<string> {
  const referenceSentence = findReferenceSentence(answerContent, source.source_id);
  const content = source.content ?? '';
  if (!referenceSentence || !content) return new Set();

  const paragraphs = content
    .split(/\n{2,}/)
    .map((item) => item.trim())
    .filter((item) => item && !item.startsWith('#'));
  const scored = paragraphs
    .map((paragraph) => ({
      paragraph,
      score: textSimilarity(referenceSentence, paragraph),
    }))
    .filter((item) => item.score >= 0.08)
    .sort((left, right) => right.score - left.score)
    .slice(0, 2);
  return new Set(scored.map((item) => normalizeText(item.paragraph)));
}

function findReferenceSentence(content: string, sourceId: string): string | null {
  const normalized = content.replace(/\n+/g, ' ');
  const pattern = new RegExp(`[^。！？.!?]*\\[?${escapeRegExp(sourceId)}\\]?[^。！？.!?]*[。！？.!?]?`);
  const match = normalized.match(pattern);
  return match?.[0]?.replace(new RegExp(`\\[?${escapeRegExp(sourceId)}\\]?`, 'g'), '').trim() || null;
}

function textSimilarity(left: string, right: string): number {
  const leftTokens = significantTokens(left);
  const rightTokens = significantTokens(right);
  if (leftTokens.size === 0 || rightTokens.size === 0) return 0;
  let overlap = 0;
  for (const token of leftTokens) {
    if (rightTokens.has(token)) overlap += 1;
  }
  return overlap / Math.sqrt(leftTokens.size * rightTokens.size);
}

function significantTokens(text: string): Set<string> {
  const normalized = normalizeText(text);
  const tokens = new Set<string>();
  for (const match of normalized.matchAll(/[\u4e00-\u9fa5]{2,}|[a-zA-Z0-9]{2,}/g)) {
    const token = match[0].toLowerCase();
    if (!STOP_WORDS.has(token)) tokens.add(token);
  }
  return tokens;
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const STOP_WORDS = new Set([
  '商品',
  '产品',
  '说明',
  '保修',
  '可以',
  '如果',
  '以及',
  '或者',
  '这个',
  '该款',
  '相关',
  '使用',
  '支持',
]);

function PlanInterruptCard({
  interrupt,
  loading,
  onApprove,
  onReject,
  onCheckout,
  planItemStatuses,
}: PlanInterruptCardProps) {
  const items = extractPlanItems(interrupt.plan);
  const planId = planIdOf(interrupt.plan);
  return (
    <div className="plan-interrupt">
      <div className="plan-interrupt__header">
        <div>
          <span>购物方案</span>
          <h3>{interrupt.confirm_info}</h3>
        </div>
        <SafetyCertificateOutlined />
      </div>
      <PlanSummary plan={interrupt.plan} items={items} />
      {items.length ? (
        <div className="plan-items">
          {items.map((item, index) => {
            const status = productPlanStatus(item.status);
            const productId = productIdOf(item);
            const itemPlanId = textOf(item.plan_id).trim() || planId;
            const itemId = textOf(item.id).trim() || null;
            const displayStatus = itemId ? planItemStatuses[itemId] ?? status : status;
            return (
              <div className="plan-item" key={textOf(item.id ?? item.product_id ?? index)}>
              <div className="plan-item__top">
                <strong>{textOf(item.name ?? item.product_name ?? `商品 ${index + 1}`)}</strong>
                <span>{formatCategoryLabel(item.category)}</span>
              </div>
              {item.unit_price ? (
                <small>参考价：¥{textOf(item.unit_price)}</small>
              ) : null}
              {item.recommendation_reason || item.reason ? (
                <p>{textOf(item.recommendation_reason ?? item.reason)}</p>
              ) : null}
              {displayStatus ? (
                <ProductStatusAction
                  productId={productId}
                  planId={itemPlanId}
                  itemId={itemId}
                  status={displayStatus}
                  onCheckout={onCheckout}
                />
              ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <pre>{JSON.stringify(interrupt.plan, null, 2)}</pre>
      )}
      <div className="plan-actions">
        <Button
          type="primary"
          icon={<CheckCircleOutlined />}
          loading={loading}
          disabled={!interrupt.action.includes('approve')}
          onClick={onApprove}
        >
          确认保存方案
        </Button>
        <Button
          danger
          icon={<StopOutlined />}
          disabled={loading || !interrupt.action.includes('reject')}
          onClick={onReject}
        >
          继续调整
        </Button>
      </div>
    </div>
  );
}

const ISSUE_TYPE_LABELS: Record<string, string> = {
  return: '退货',
  exchange: '换货',
  repair: '维修',
  refund: '退款',
  other: '其他',
};

function AfterSalesInterruptCard({
  interrupt,
  loading,
  onApprove,
  onReject,
}: {
  interrupt: ActionInterrupt;
  loading: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  const ticket = (interrupt.ticket ?? {}) as Record<string, unknown>;
  const issueType = textOf(ticket.issue_type);
  const orderId = textOf(ticket.order_id);
  const desiredResolution = textOf(ticket.desired_resolution);
  return (
    <div className="plan-interrupt">
      <div className="plan-interrupt__header">
        <div>
          <span>售后确认</span>
          <h3>{interrupt.confirm_info}</h3>
        </div>
        <SafetyCertificateOutlined />
      </div>
      <div className="plan-items">
        <div className="plan-item">
          <div className="plan-item__top">
            <strong>售后申请信息</strong>
            {issueType ? <span>{ISSUE_TYPE_LABELS[issueType] ?? issueType}</span> : null}
          </div>
          {ticket.issue_description ? <p>{textOf(ticket.issue_description)}</p> : null}
          {desiredResolution ? <p>期望处理：{desiredResolution}</p> : null}
          <small>{orderId ? `订单 ID：${orderId}` : ''}</small>
        </div>
      </div>
      <div className="plan-actions">
        <Button
          type="primary"
          icon={<CheckCircleOutlined />}
          loading={loading}
          disabled={!interrupt.action.includes('approve')}
          onClick={onApprove}
        >
          确认提交申请
        </Button>
        <Button
          danger
          icon={<StopOutlined />}
          disabled={loading || !interrupt.action.includes('reject')}
          onClick={onReject}
        >
          取消申请
        </Button>
      </div>
    </div>
  );
}

type ProductPlanStatus = 'pending' | 'ordered' | 'fulfilled';

const PRODUCT_STATUS_LABELS: Record<ProductPlanStatus, string> = {
  pending: '待下单',
  ordered: '已下单',
  fulfilled: '已完成',
};

function productPlanStatus(value: unknown): ProductPlanStatus | null {
  const status = textOf(value).toLowerCase();
  if (status === 'pending' || status === 'ordered' || status === 'fulfilled') return status;
  return null;
}

function productIdOf(record: Record<string, unknown>): string | null {
  const productId = textOf(record.product_id).trim();
  return productId || null;
}

function planIdOf(plan: unknown): string | null {
  if (!plan || typeof plan !== 'object') return null;
  const planId = textOf((plan as Record<string, unknown>).id).trim();
  return planId || null;
}

function collectPlanIds(messages: ChatMessage[], interrupt: ActionInterrupt | null): string[] {
  const planIds = new Set<string>();
  messages.forEach((message) => {
    (message.additionalInfo ?? []).forEach((info) => {
      if (info.type !== 'products') return;
      info.products.forEach((product) => {
        addPlanId(planIds, product.plan_id);
      });
    });
  });
  if (interrupt) {
    addPlanId(planIds, planIdOf(interrupt.plan));
    extractPlanItems(interrupt.plan).forEach((item) => addPlanId(planIds, item.plan_id));
  }
  return Array.from(planIds).sort();
}

function mergePlanItemStatuses(plans: unknown[]): Record<string, ProductPlanStatus> {
  const statuses: Record<string, ProductPlanStatus> = {};
  plans.forEach((plan) => {
    extractPlanItems(plan).forEach((item) => {
      const itemId = textOf(item.id).trim();
      const status = productPlanStatus(item.status);
      if (itemId && status) statuses[itemId] = status;
    });
  });
  return statuses;
}

function addPlanId(target: Set<string>, value: unknown) {
  const planId = textOf(value).trim();
  if (planId) target.add(planId);
}

function ProductStatusAction({
  productId,
  planId,
  itemId,
  status,
  onCheckout,
}: {
  productId: string | null;
  planId: string | null;
  itemId: string | null;
  status: ProductPlanStatus;
  onCheckout: (target: CheckoutTarget) => void;
}) {
  const canCheckout = status === 'pending' && productId !== null && planId !== null && itemId !== null;
  return (
    <div className="product-status-row">
      <span className={`product-status product-status--${status}`}>
        {PRODUCT_STATUS_LABELS[status]}
      </span>
      {status === 'pending' ? (
        <Button
          size="small"
          type="primary"
          icon={<ShoppingCartOutlined />}
          disabled={!canCheckout}
          onClick={() => {
            if (productId && planId && itemId) onCheckout({ productId, planId, itemId });
          }}
        >
          去下单
        </Button>
      ) : (
        <span className="product-status-note">
          {status === 'ordered' ? '已下单，可在售后中查询' : '已完成'}
        </span>
      )}
    </div>
  );
}

function PlanSummary({
  plan,
  items,
}: {
  plan: unknown;
  items: Array<Record<string, unknown>>;
}) {
  if (!plan || typeof plan !== 'object') return null;
  const record = plan as Record<string, unknown>;
  const name = record.name ?? record.plan_name ?? record.title;
  const summary = record.summary ?? record.budget_note ?? record.recommendation_reason;
  const itemBudget = items.reduce((total, item) => {
    const price = Number(item.unit_price);
    return Number.isFinite(price) ? total + price : total;
  }, 0);
  const budget = record.total_budget ?? (itemBudget > 0 ? itemBudget : null);
  if (!name && !summary && !budget && items.length === 0) return null;
  return (
    <div className="plan-summary">
      <div>
        {name ? <strong>{textOf(name)}</strong> : null}
        {summary ? <p>{textOf(summary)}</p> : null}
      </div>
      <dl>
        <div>
          <dt>商品数</dt>
          <dd>{items.length}</dd>
        </div>
        {budget ? (
          <div>
            <dt>预算参考</dt>
            <dd>¥{textOf(budget)}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

function extractPlanItems(plan: unknown): Array<Record<string, unknown>> {
  if (!plan || typeof plan !== 'object') return [];
  const record = plan as Record<string, unknown>;
  const rawItems = record.items ?? record.plan_items ?? record.products;
  return Array.isArray(rawItems)
    ? rawItems.filter((item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object',
      )
    : [];
}

function textOf(value: unknown): string {
  if (value === null || value === undefined) return '';
  return typeof value === 'string' ? value : String(value);
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function normalizeHistoryMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((message) => ({
    id: message.id,
    role: message.role,
    content: message.content,
    additionalInfo: normalizeAdditionalInfo(message.additional_info),
  }));
}

function isUnauthorized(reason: unknown): boolean {
  return reason instanceof ApiError && reason.status === 401;
}

function formatThreadTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (num: number) => String(num).padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
