"use strict";

import { useEffect, useMemo, useRef, useState } from "react";

const INITIAL_CONVERSATIONS = [
  {
    id: "chat-1",
    name: "Ananya Sharma",
    initials: "AS",
    color: "bg-rose-100 text-rose-700",
    online: true,
    unread: 2,
    lastTime: "10:42 AM",
    order: "#CW-10842",
    product: "Organic wellness bundle",
    amount: "₹2,499",
    status: "Processing",
    messages: [
      { id: "1-1", from: "them", text: "Hi! I just placed an order for the wellness bundle.", time: "10:31 AM" },
      { id: "1-2", from: "me", text: "Hello Ananya! Thank you for choosing our store. How can I help?", time: "10:34 AM" },
      { id: "1-3", from: "them", text: "Could you tell me if the ingredients are suitable for sensitive skin?", time: "10:42 AM" },
    ],
  },
  {
    id: "chat-2",
    name: "Rohan Mehta",
    initials: "RM",
    color: "bg-sky-100 text-sky-700",
    online: false,
    unread: 0,
    lastTime: "9:18 AM",
    order: "#CW-10821",
    product: "Handcrafted ceramic set",
    amount: "₹1,850",
    status: "Shipped",
    messages: [
      { id: "2-1", from: "them", text: "The package arrived safely. The cups are lovely!", time: "9:06 AM" },
      { id: "2-2", from: "me", text: "That is wonderful to hear. Thank you for letting us know!", time: "9:18 AM" },
    ],
  },
  {
    id: "chat-3",
    name: "Priya Nair",
    initials: "PN",
    color: "bg-violet-100 text-violet-700",
    online: true,
    unread: 1,
    lastTime: "Yesterday",
    order: "#CW-10798",
    product: "Natural skincare kit",
    amount: "₹3,200",
    status: "Delivered",
    messages: [
      { id: "3-1", from: "them", text: "Is the face oil okay to use in the morning?", time: "Yesterday" },
    ],
  },
  {
    id: "chat-4",
    name: "Kabir Patel",
    initials: "KP",
    color: "bg-amber-100 text-amber-700",
    online: false,
    unread: 0,
    lastTime: "Yesterday",
    order: "#CW-10772",
    product: "Cotton everyday tote",
    amount: "₹899",
    status: "Delivered",
    messages: [
      { id: "4-1", from: "them", text: "Do you have this tote in another color?", time: "Yesterday" },
      { id: "4-2", from: "me", text: "We have it in natural beige and indigo. I can share photos if you like.", time: "Yesterday" },
    ],
  },
  {
    id: "chat-5",
    name: "Meera Iyer",
    initials: "MI",
    color: "bg-emerald-100 text-emerald-700",
    online: false,
    unread: 0,
    lastTime: "Tue",
    order: "#CW-10760",
    product: "Aromatic candle trio",
    amount: "₹1,299",
    status: "Delivered",
    messages: [
      { id: "5-1", from: "them", text: "These make such a thoughtful gift. Thank you!", time: "Tue" },
    ],
  },
  {
    id: "chat-admin-1",
    name: "Crowina Support",
    initials: "CS",
    color: "bg-indigo-100 text-indigo-700",
    online: true,
    unread: 1,
    lastTime: "10:12 AM",
    type: "admin",
    roleLabel: "Admin support",
    messages: [
      { id: "admin-1", from: "them", text: "Hi! We noticed your store profile is almost complete. Can we help with anything?", time: "10:08 AM" },
      { id: "admin-2", from: "me", text: "Thanks, I am adding the last few details now.", time: "10:10 AM" },
      { id: "admin-3", from: "them", text: "Great. Let us know if you need help with your catalog.", time: "10:12 AM" },
    ],
  },
  {
    id: "chat-seller-1",
    name: "Nisha · Earth & Ember",
    initials: "NE",
    color: "bg-teal-100 text-teal-700",
    online: true,
    unread: 0,
    lastTime: "9:45 AM",
    type: "seller",
    roleLabel: "Seller",
    messages: [
      { id: "seller-1", from: "them", text: "Would you be interested in joining a weekend maker showcase?", time: "9:40 AM" },
      { id: "seller-2", from: "me", text: "That sounds lovely. Please send me the details!", time: "9:45 AM" },
    ],
  },
  {
    id: "chat-seller-invite",
    name: "Arjun · The Paper Garden",
    initials: "AP",
    color: "bg-cyan-100 text-cyan-700",
    online: false,
    unread: 0,
    lastTime: "9:02 AM",
    type: "seller",
    roleLabel: "Seller",
    inviteStatus: "incoming_pending",
    inviteMessage: "Hi! I would love to connect and exchange ideas about the upcoming seller showcase.",
    messages: [],
  },
  {
    id: "chat-group-1",
    name: "Weekend Makers",
    initials: "WM",
    color: "bg-fuchsia-100 text-fuchsia-700",
    online: true,
    unread: 3,
    lastTime: "9:30 AM",
    type: "group",
    roleLabel: "Group · 4 members",
    participants: ["You", "Nisha · Earth & Ember", "Kabir · Loom House", "Crowina Support"],
    messages: [
      { id: "group-1", from: "them", sender: "Nisha", text: "Welcome everyone! I have shared the draft showcase schedule.", time: "9:16 AM" },
      { id: "group-2", from: "me", text: "Thanks, the timing works for my store.", time: "9:22 AM" },
      { id: "group-3", from: "them", sender: "Crowina Support", text: "I can help coordinate the product feature slots.", time: "9:30 AM" },
    ],
  },
];

const QUICK_REPLIES = [
  "Thanks for reaching out! I’ll check and get back to you.",
  "Your order is being prepared. We’ll keep you updated.",
  "Happy to help! Is there anything else you need?",
];

const NEW_CHAT_CONTACTS = [
  { name: "Crowina Support", initials: "CS", color: "bg-indigo-100 text-indigo-700", type: "admin", roleLabel: "Admin support" },
  { name: "Nisha · Earth & Ember", initials: "NE", color: "bg-teal-100 text-teal-700", type: "seller", roleLabel: "Seller" },
  { name: "Arjun · The Paper Garden", initials: "AP", color: "bg-cyan-100 text-cyan-700", type: "seller", roleLabel: "Seller" },
  { name: "Ananya Sharma", initials: "AS", color: "bg-rose-100 text-rose-700", type: "customer", roleLabel: "Customer" },
];

const cx = (...classes) => classes.filter(Boolean).join(" ");

function Icon({ name, className = "" }) {
  return <i className={cx("bi", `bi-${name}`, className)} aria-hidden="true" />;
}

function SellerChat() {
  const [conversations, setConversations] = useState(INITIAL_CONVERSATIONS);
  const [activeId, setActiveId] = useState(INITIAL_CONVERSATIONS[0].id);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All messages");
  const [channel, setChannel] = useState("All");
  const [draft, setDraft] = useState("");
  const [showOrderDetails, setShowOrderDetails] = useState(false);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showCall, setShowCall] = useState("");
  const [callAudioEnabled, setCallAudioEnabled] = useState(true);
  const [callVideoEnabled, setCallVideoEnabled] = useState(true);
  const [groupName, setGroupName] = useState("");
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [notice, setNotice] = useState("");
  const messagesEndRef = useRef(null);
  const composerRef = useRef(null);

  const activeChat = conversations.find((chat) => chat.id === activeId);
  const unreadCount = conversations.reduce((sum, chat) => sum + chat.unread, 0);
  const filteredChats = useMemo(() => {
    const term = query.trim().toLowerCase();
    return conversations.filter((chat) => {
      const matchesQuery = !term || `${chat.name} ${chat.product || ""} ${chat.order || ""} ${chat.roleLabel || ""}`.toLowerCase().includes(term);
      const matchesChannel = channel === "All"
        || (channel === "Invites" && Boolean(chat.inviteStatus && chat.inviteStatus !== "accepted"))
        || (channel !== "Invites" && (chat.type || "customer") === channel.toLowerCase().replace(/s$/, ""));
      return matchesQuery && matchesChannel && (filter === "All messages" || chat.unread > 0);
    });
  }, [conversations, filter, query, channel]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeId, activeChat?.messages.length]);

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = window.setTimeout(() => setNotice(""), 2800);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const openChat = (chatId) => {
    setActiveId(chatId);
    setShowOrderDetails(false);
    setConversations((current) => current.map((chat) =>
      chat.id === chatId ? { ...chat, unread: 0 } : chat
    ));
  };

  const sendMessage = (event) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !activeChat) return;
    const message = {
      id: `${activeChat.id}-${Date.now()}`,
      from: "me",
      text,
      time: new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date()),
    };
    setConversations((current) => current.map((chat) =>
      chat.id === activeChat.id
        ? { ...chat, messages: [...chat.messages, message], lastTime: "Just now" }
        : chat
    ));
    setDraft("");
  };

  const insertQuickReply = (reply) => {
    setDraft(reply);
    composerRef.current?.focus();
  };

  const startConversation = (contact) => {
    const existing = conversations.find((chat) => chat.name === contact.name && chat.type === contact.type);
    if (existing) {
      openChat(existing.id);
    } else {
      const newChat = {
        id: `chat-${contact.type}-${contact.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        ...contact,
        online: false,
        unread: 0,
        lastTime: "Just now",
        inviteStatus: "outgoing_pending",
        messages: [],
      };
      setConversations((current) => [newChat, ...current]);
      setActiveId(newChat.id);
      setChannel("Invites");
      setNotice(`Chat invitation sent to ${contact.name}.`);
    }
    setShowNewChat(false);
  };

  const acceptInvite = (chatId) => {
    setConversations((current) => current.map((chat) => chat.id === chatId
      ? {
        ...chat,
        inviteStatus: "accepted",
        unread: 0,
        messages: [{
          id: `${chat.id}-accepted`,
          from: "system",
          text: "You accepted the invitation. You can now chat.",
          time: new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date()),
        }],
      }
      : chat
    ));
    setChannel("All");
    setNotice("Invitation accepted. You can now send messages.");
  };

  const declineInvite = (chatId) => {
    setConversations((current) => current.filter((chat) => chat.id !== chatId));
    setActiveId("");
    setNotice("Invitation declined.");
  };

  const previewInviteAcceptance = (chatId) => {
    setConversations((current) => current.map((chat) => chat.id === chatId
      ? {
        ...chat,
        inviteStatus: "accepted",
        messages: [{
          id: `${chat.id}-accepted-preview`,
          from: "system",
          text: "Invitation accepted (local preview).",
          time: new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date()),
        }],
      }
      : chat
    ));
    setNotice("Preview: the invitation is accepted and chat is now available.");
  };

  const createGroup = (event) => {
    event.preventDefault();
    const name = groupName.trim();
    if (!name || selectedMembers.length < 2) return;
    const group = {
      id: `group-${conversations.length}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      name,
      initials: name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(),
      color: "bg-fuchsia-100 text-fuchsia-700",
      online: true,
      unread: 0,
      lastTime: "Just now",
      type: "group",
      roleLabel: `Group · ${selectedMembers.length + 1} members`,
      participants: ["You", ...selectedMembers],
      messages: [],
    };
    setConversations((current) => [group, ...current]);
    setActiveId(group.id);
    setChannel("Groups");
    setGroupName("");
    setSelectedMembers([]);
    setShowNewChat(false);
  };

  const toggleGroupMember = (member) => {
    setSelectedMembers((current) => current.includes(member)
      ? current.filter((selected) => selected !== member)
      : [...current, member]);
  };

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[#e9edef] p-2 text-slate-900 sm:p-4 lg:p-6">
      <style>{`
        @keyframes chat-enter { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: translateY(0) } }
        @keyframes chat-message { from { opacity: 0; transform: translateY(6px) scale(.99) } to { opacity: 1; transform: translateY(0) scale(1) } }
        @keyframes chat-online { 50% { box-shadow: 0 0 0 5px rgba(34,197,94,.12) } }
        .chat-enter { animation: chat-enter .35s cubic-bezier(.2,.75,.25,1) both }
        .chat-message-enter { animation: chat-message .22s ease-out both }
        .chat-online-pulse { animation: chat-online 2s ease-in-out infinite }
        .chat-whatsapp-wallpaper {
          background-color: #efeae2;
          background-image: radial-gradient(rgba(15, 23, 42, .045) .7px, transparent .7px);
          background-size: 18px 18px;
        }
        @media (prefers-reduced-motion: reduce) {
          .chat-enter, .chat-message-enter, .chat-online-pulse { animation: none !important; }
        }
      `}</style>

      <div className="mx-auto max-w-[1600px]">
        <header className="chat-enter mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-5">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-white px-2.5 py-1 text-[10px] font-bold text-emerald-700 shadow-sm">
              <span className="chat-online-pulse h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Customer care
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-950 sm:text-[28px]">Seller messages</h1>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">Chat with customers, sellers, and marketplace support.</p>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <div className="flex min-h-10 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-[11px] text-slate-500 sm:flex-none">
              <Icon name="clock-history" className="text-amber-600" />
              <span>Typical reply</span>
              <strong className="text-slate-800">~ 15 min</strong>
            </div>
            <button
              type="button"
              onClick={() => setNotice("Conversation tools will be available when messaging is connected.")}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200"
              aria-label="More messaging options"
            >
              <Icon name="three-dots" />
            </button>
          </div>
        </header>

        <section className="chat-enter relative grid h-[min(820px,calc(100dvh-160px))] min-h-[520px] grid-cols-1 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-[0_12px_40px_rgba(15,23,42,.10)] md:grid-cols-[minmax(260px,340px)_minmax(0,1fr)] xl:grid-cols-[minmax(270px,340px)_minmax(0,1fr)_minmax(220px,270px)]">
          <aside className={cx(
            "min-h-0 flex-col border-r border-slate-200 bg-white",
            activeId ? "hidden md:flex" : "flex"
          )} aria-label="Conversations">
            <div className="border-b border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold">Inbox</h2>
                  <p className="mt-0.5 text-[10px] text-slate-400">{conversations.length} conversations</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-extrabold text-amber-800">
                    {unreadCount} unread
                  </span>
                  <button type="button" onClick={() => setShowNewChat(true)} aria-label="Start a chat or create a group" className="grid h-8 w-8 place-items-center rounded-lg bg-[#00a884] text-white transition hover:bg-[#008f72] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200">
                    <Icon name="plus-lg" />
                  </button>
                </div>
              </div>
              <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Conversation type">
                {["All", "Customers", "Sellers", "Admin", "Groups", "Invites"].map((item) => (
                  <button type="button" key={item} onClick={() => setChannel(item)} aria-pressed={channel === item}
                    className={cx("shrink-0 rounded-full px-2.5 py-1.5 text-[9px] font-bold transition", channel === item ? "bg-[#d9fdd3] text-[#075e54]" : "bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800")}>
                    {item}{item === "Invites" ? ` (${conversations.filter((chat) => chat.inviteStatus && chat.inviteStatus !== "accepted").length})` : ""}
                  </button>
                ))}
              </div>
              <label className="mt-4 flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-400 focus-within:border-amber-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-amber-100">
                <Icon name="search" className="text-xs" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search people or orders"
                  aria-label="Search conversations"
                  className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
                />
                {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="text-slate-400 hover:text-slate-700"><Icon name="x" /></button>}
              </label>
              <div className="mt-3 grid grid-cols-2 rounded-xl bg-slate-100 p-1" role="group" aria-label="Filter conversations">
                {["All messages", "Unread"].map((option) => (
                  <button
                    type="button"
                    key={option}
                    onClick={() => setFilter(option)}
                    aria-pressed={filter === option}
                    className={cx(
                      "min-h-8 rounded-lg px-2 text-[10px] font-bold transition",
                      filter === option ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                    )}
                  >{option}{option === "Unread" && unreadCount > 0 ? ` (${unreadCount})` : ""}</button>
                ))}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {filteredChats.map((chat) => {
                const lastMessage = chat.messages[chat.messages.length - 1];
                const selected = activeId === chat.id;
                return (
                  <button
                    type="button"
                    key={chat.id}
                    onClick={() => openChat(chat.id)}
                    aria-current={selected ? "true" : undefined}
                    className={cx(
                      "flex w-full items-start gap-3 border-b border-slate-100 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500",
                                selected && "bg-[#f0f2f5] hover:bg-[#f0f2f5]"
                    )}
                  >
                    <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100">
                      <span className={cx("grid h-full w-full place-items-center rounded-full text-xs font-extrabold", chat.color)}>{chat.initials}</span>
                      {chat.online && <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" title="Online" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-extrabold text-slate-800">{chat.name}</span>
                        <span className="shrink-0 text-[9px] text-slate-400">{chat.lastTime}</span>
                      </span>
                      <span className="mt-1 block truncate text-[10px] text-slate-500">
                        {chat.inviteStatus === "incoming_pending" ? "Wants to connect · invitation" : chat.inviteStatus === "outgoing_pending" ? "Invitation sent · waiting for acceptance" : lastMessage ? `${lastMessage.from === "me" ? "You: " : ""}${lastMessage.text}` : "Start the conversation"}
                      </span>
                      <span className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="truncate text-[9px] font-semibold text-slate-400">{chat.order || chat.roleLabel}</span>
                        {chat.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[9px] font-black text-white">{chat.unread}</span>}
                      </span>
                    </span>
                  </button>
                );
              })}
              {filteredChats.length === 0 && (
                <div className="px-5 py-12 text-center">
                  <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-slate-100 text-slate-400"><Icon name="chat-square-text" /></span>
                  <p className="mt-3 text-xs font-bold text-slate-700">{query ? "No conversations found" : "All caught up"}</p>
                  <p className="mt-1 text-[10px] text-slate-400">{query ? "Try another name or order number." : "There are no unread messages."}</p>
                </div>
              )}
            </div>
            <div className="border-t border-slate-100 p-3 text-center text-[9px] text-slate-400">
              Local preview · sample conversations
            </div>
          </aside>

          {activeChat ? (
            <section className={cx(
              "min-h-0 min-w-0 flex-col chat-whatsapp-wallpaper",
              activeId ? "flex" : "hidden md:flex"
            )} aria-label={`Conversation with ${activeChat.name}`}>
              <header className="flex min-h-[66px] items-center gap-2 border-b border-emerald-800/20 bg-[#075e54] px-3 text-white sm:gap-3 sm:px-5">
                <button
                  type="button"
                  onClick={() => setActiveId("")}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white/80 transition hover:bg-white/10 md:hidden"
                  aria-label="Back to conversations"
                ><Icon name="arrow-left" /></button>
                <span className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-full text-[11px] font-extrabold", activeChat.color)}>{activeChat.initials}</span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-xs font-extrabold text-white sm:text-sm">{activeChat.name}</h2>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[9px] text-emerald-50/80">
                    <span className={cx("h-1.5 w-1.5 rounded-full", activeChat.online ? "bg-emerald-300" : "bg-white/40")} />
                    {activeChat.inviteStatus === "incoming_pending" ? "Invited you to connect" : activeChat.inviteStatus === "outgoing_pending" ? "Invite sent · waiting for acceptance" : activeChat.online ? "Online now" : "Usually replies within a day"}{activeChat.roleLabel ? ` · ${activeChat.roleLabel}` : ""}
                  </p>
                </div>
                <button type="button" disabled={Boolean(activeChat.inviteStatus && activeChat.inviteStatus !== "accepted")} onClick={() => setShowCall("voice")} aria-label={`Start voice call with ${activeChat.name}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white/90 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200"><Icon name="telephone" /></button>
                <button type="button" disabled={Boolean(activeChat.inviteStatus && activeChat.inviteStatus !== "accepted")} onClick={() => setShowCall("video")} aria-label={`Start video call with ${activeChat.name}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white/90 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200"><Icon name="camera-video" /></button>
                {(activeChat.type === "customer" || !activeChat.type) && <button
                  type="button"
                  onClick={() => setShowOrderDetails((open) => !open)}
                  className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/20 px-2.5 text-[10px] font-bold text-white transition hover:bg-white/10 xl:hidden"
                  aria-expanded={showOrderDetails}
                ><Icon name="bag-check" /><span className="hidden min-[420px]:inline">Order</span><Icon name="chevron-down" className="text-[8px]" /></button>}
                <button
                  type="button"
                  onClick={() => setNotice("This conversation is part of the frontend design preview.")}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white/90 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200"
                  aria-label="Conversation options"
                ><Icon name="three-dots-vertical" /></button>
              </header>

              {showOrderDetails && (
                <div className="border-b border-amber-100 bg-amber-50/70 px-4 py-3 xl:hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    <span className="font-extrabold text-slate-800">{activeChat.order} <span className="font-medium text-slate-500">· {activeChat.product}</span></span>
                    <span className="font-extrabold text-slate-800">{activeChat.amount}</span>
                  </div>
                  <p className="mt-1 text-[9px] text-slate-500">Order status: {activeChat.status}</p>
                </div>
              )}

              {activeChat.inviteStatus === "incoming_pending" && (
                <div className="border-b border-emerald-100 bg-white px-4 py-4 sm:px-6">
                  <div className="mx-auto flex max-w-2xl flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1"><p className="text-xs font-extrabold text-slate-800">Chat invitation</p><p className="mt-1 text-[11px] leading-5 text-slate-600">{activeChat.inviteMessage}</p><p className="mt-1 text-[9px] text-slate-400">Accept to start messaging and calling.</p></div>
                    <div className="flex shrink-0 gap-2">
                      <button type="button" onClick={() => declineInvite(activeChat.id)} className="rounded-xl border border-slate-200 px-4 py-2 text-[10px] font-bold text-slate-600 transition hover:bg-slate-50">Decline</button>
                      <button type="button" onClick={() => acceptInvite(activeChat.id)} className="rounded-xl bg-[#00a884] px-4 py-2 text-[10px] font-extrabold text-white transition hover:bg-[#008f72]">Accept invite</button>
                    </div>
                  </div>
                </div>
              )}

              {activeChat.inviteStatus === "outgoing_pending" && (
                <div className="border-b border-emerald-100 bg-white px-4 py-4 sm:px-6">
                  <div className="mx-auto flex max-w-2xl items-center gap-3 rounded-xl bg-[#e7f8f3] p-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#008f72]"><Icon name="person-check" /></span>
                    <div className="min-w-0 flex-1"><p className="text-[11px] font-extrabold text-slate-800">Invitation sent</p><p className="mt-0.5 text-[9px] leading-4 text-slate-600">You can message or call after {activeChat.name} accepts your request.</p></div>
                    <button type="button" onClick={() => previewInviteAcceptance(activeChat.id)} className="shrink-0 rounded-lg border border-emerald-200 bg-white px-2.5 py-2 text-[9px] font-bold text-[#008f72] transition hover:bg-emerald-50">Preview accept</button>
                  </div>
                </div>
              )}

              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 py-4 sm:px-6 sm:py-5">
                {activeChat.inviteStatus !== "incoming_pending" && activeChat.inviteStatus !== "outgoing_pending" && <div className="mx-auto mb-5 max-w-[90%] rounded-xl border border-emerald-100 bg-[#f0fdf4]/95 px-3 py-2 text-center text-[9px] leading-4 text-slate-600 shadow-sm">
                  <Icon name="lock-fill" className="mr-1 text-[#00a884]" />
                  Private chat preview with <strong className="text-slate-700">{activeChat.name}</strong>.
                </div>}
                <div className="mb-4 flex items-center gap-3 text-[9px] font-semibold text-slate-400">
                  <span className="h-px flex-1 bg-slate-200" /><span>Today</span><span className="h-px flex-1 bg-slate-200" />
                </div>
                <div className="space-y-3">
                  {activeChat.messages.map((message, index) => {
                    if (message.from === "system") {
                      return <div key={message.id} className="mx-auto max-w-[90%] rounded-lg bg-white/80 px-3 py-1.5 text-center text-[9px] font-semibold text-slate-500 shadow-sm">{message.text}</div>;
                    }
                    const mine = message.from === "me";
                    const previous = activeChat.messages[index - 1];
                    const showAvatar = !mine && previous?.from !== "them";
                    return (
                      <div key={message.id} className={cx("chat-message-enter flex items-end gap-2", mine ? "justify-end" : "justify-start")} style={{ animationDelay: `${Math.min(index * 30, 180)}ms` }}>
                        {!mine && (
                          <span className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-full text-[8px] font-extrabold", showAvatar ? activeChat.color : "invisible")}>{activeChat.initials}</span>
                        )}
                        <div className={cx("max-w-[86%] sm:max-w-[72%]", mine && "items-end")}>
                          {!mine && activeChat.type === "group" && message.sender && <p className="mb-1 ml-1 text-[9px] font-bold text-slate-500">{message.sender}</p>}
                          <div className={cx(
                            "rounded-2xl px-3.5 py-2.5 text-[11px] leading-[1.65] shadow-sm sm:px-4 sm:text-xs",
                            mine ? "rounded-br-md bg-[#d9fdd3] text-slate-800" : "rounded-bl-md border border-white/70 bg-white text-slate-700"
                          )}>{message.text}</div>
                          <div className={cx("mt-1 flex items-center gap-1 text-[9px] text-slate-400", mine && "justify-end")}>
                            <time>{message.time}</time>
                            {mine && <Icon name="check2-all" className="text-[#53bdeb]" />}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
                <div className="mt-auto min-h-4" />
              </div>

              {activeChat.inviteStatus && activeChat.inviteStatus !== "accepted" ? (
                <div className="border-t border-slate-200 bg-white p-4 text-center">
                  <p className="text-[10px] font-semibold text-slate-500">Messaging is locked until the invitation is accepted.</p>
                </div>
              ) : (
              <div className="border-t border-slate-200 bg-[#f0f2f5] p-3 sm:px-5 sm:py-4">
                <div className="mb-2 flex items-center gap-2 overflow-x-auto pb-1">
                  <span className="shrink-0 text-[9px] font-bold text-slate-400">Quick reply</span>
                  {QUICK_REPLIES.map((reply, index) => (
                    <button
                      type="button"
                      key={reply}
                      onClick={() => insertQuickReply(reply)}
                      className="max-w-[46vw] shrink-0 truncate rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[9px] font-semibold text-slate-500 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 sm:max-w-[220px]"
                      aria-label={`Insert quick reply ${index + 1}: ${reply}`}
                    >{reply}</button>
                  ))}
                </div>
                <form onSubmit={sendMessage} className="flex items-end gap-2 rounded-3xl border border-slate-200 bg-white p-2 transition focus-within:border-[#00a884] focus-within:ring-4 focus-within:ring-emerald-100">
                  <button type="button" onClick={() => setNotice("Attachments will be available when messaging is connected.")} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label="Attach a file"><Icon name="paperclip" /></button>
                  <label className="sr-only" htmlFor="seller-chat-message">Write a message</label>
                  <textarea
                    id="seller-chat-message"
                    ref={composerRef}
                    rows={1}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        event.currentTarget.form?.requestSubmit();
                      }
                    }}
                    placeholder={activeChat.type === "group" ? `Message ${activeChat.name}…` : `Message ${activeChat.name.split(" ")[0]}…`}
                    className="max-h-24 min-h-9 min-w-0 flex-1 resize-y bg-transparent px-1 py-2 text-xs leading-5 text-slate-800 outline-none placeholder:text-slate-400"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#00a884] text-white shadow-sm transition hover:bg-[#008f72] active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-300"
                    aria-label="Send message"
                  ><Icon name="send-fill" className="text-xs" /></button>
                </form>
                <p className="mt-1.5 hidden text-[9px] text-slate-400 sm:block">Press Enter to send · Shift + Enter for a new line</p>
              </div>
              )}
            </section>
          ) : (
            <section className="hidden min-h-0 flex-col items-center justify-center bg-[#fbfcfe] px-6 text-center md:flex">
              <span className="grid h-16 w-16 place-items-center rounded-3xl bg-amber-50 text-amber-700"><Icon name="chat-square-heart" className="text-2xl" /></span>
              <h2 className="mt-4 text-base font-extrabold">Your inbox, all in one place</h2>
              <p className="mt-2 max-w-xs text-xs leading-5 text-slate-500">Choose a conversation to reply, answer product questions, and help customers with their orders.</p>
            </section>
          )}

          {activeChat && (
            <aside className="hidden min-h-0 flex-col border-l border-slate-200 bg-white xl:flex" aria-label={activeChat.type === "customer" || !activeChat.type ? "Customer and order details" : "Conversation details"}>
              <div className="border-b border-slate-100 px-4 py-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-slate-400">{activeChat.type === "group" ? "Group conversation" : activeChat.roleLabel || "Customer"}</p>
                <div className="mt-3 flex items-center gap-3">
                  <span className={cx("grid h-10 w-10 place-items-center rounded-full text-xs font-extrabold", activeChat.color)}>{activeChat.initials}</span>
                  <div className="min-w-0"><p className="truncate text-xs font-extrabold">{activeChat.name}</p><p className="mt-0.5 text-[9px] text-slate-400">{activeChat.roleLabel || "Customer"}</p></div>
                </div>
                {activeChat.type !== "group" && <button type="button" onClick={() => setShowProfile(true)} className="mt-3 w-full rounded-lg border border-slate-200 py-2 text-[10px] font-bold text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-[#075e54]">View profile</button>}
              </div>
              {(activeChat.type === "customer" || !activeChat.type) ? <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-slate-400">Related order</p>
                  <button type="button" aria-label="More order options" onClick={() => setNotice("Order tools will be available when connected.")} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"><Icon name="three-dots" /></button>
                </div>
                <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
                  <div className="grid h-24 place-items-center bg-gradient-to-br from-amber-50 via-orange-50 to-rose-50 text-3xl text-amber-700"><Icon name="box-seam" /></div>
                  <div className="p-3">
                    <p className="text-[10px] font-extrabold text-slate-800">{activeChat.product}</p>
                    <p className="mt-1 text-[9px] text-slate-400">{activeChat.order}</p>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-900">{activeChat.amount}</span>
                      <span className={cx(
                        "rounded-full px-2 py-1 text-[8px] font-bold",
                        activeChat.status === "Delivered" ? "bg-emerald-50 text-emerald-700" : activeChat.status === "Shipped" ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-700"
                      )}>{activeChat.status}</span>
                    </div>
                  </div>
                </div>
                <button type="button" onClick={() => setShowOrderModal(true)} className="mt-3 w-full rounded-lg bg-slate-900 py-2.5 text-[10px] font-bold text-white transition hover:bg-slate-800">Open order details</button>
              </div> : <div className="p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-slate-400">{activeChat.type === "group" ? "Members" : "About this chat"}</p>
                {activeChat.type === "group" ? (
                  <ul className="mt-3 space-y-3">
                    {(activeChat.participants || []).map((member) => <li key={member} className="flex items-center gap-2 text-[10px] font-semibold text-slate-600"><span className="grid h-7 w-7 place-items-center rounded-full bg-slate-100 text-[8px] font-extrabold text-slate-700">{member.split(/\s+/).map((part) => part[0]).slice(0, 2).join("")}</span><span className="truncate">{member}</span></li>)}
                  </ul>
                ) : <p className="mt-3 text-[10px] leading-5 text-slate-500">{activeChat.type === "admin" ? "Get help with your seller account, store setup, and marketplace questions." : "Connect with another seller to share ideas and coordinate."}</p>}
              </div>}
              <div className="mt-auto border-t border-slate-100 p-4">
                <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3">
                  <Icon name="lightbulb" className="mt-0.5 text-amber-600" />
                  <p className="text-[9px] leading-4 text-slate-500">Keep conversations respectful. Never share passwords or payment details in chat.</p>
                </div>
              </div>
            </aside>
          )}
        </section>

        {showOrderModal && activeChat && (activeChat.type === "customer" || !activeChat.type) && (
          <div
            className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setShowOrderModal(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="chat-order-title"
              className="chat-enter max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:max-w-xl sm:rounded-3xl"
            >
              <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-[#008f72]"><Icon name="bag-check" /></span>
                  <div className="min-w-0">
                    <h2 id="chat-order-title" className="truncate text-sm font-black text-slate-900">Order details</h2>
                    <p className="mt-0.5 text-[10px] text-slate-500">{activeChat.order || "Order information"}</p>
                  </div>
                </div>
                <button type="button" onClick={() => setShowOrderModal(false)} aria-label="Close order details" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-500 transition hover:bg-slate-100"><Icon name="x-lg" /></button>
              </header>

              <div className="space-y-5 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4">
                  <div><p className="text-[9px] font-extrabold uppercase tracking-[.12em] text-slate-400">Order status</p><span className={cx(
                    "mt-2 inline-flex rounded-full px-3 py-1.5 text-[10px] font-extrabold",
                    activeChat.status === "Delivered" ? "bg-emerald-100 text-emerald-800" : activeChat.status === "Shipped" ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"
                  )}>{activeChat.status || "Processing"}</span></div>
                  <div className="text-right"><p className="text-[9px] font-extrabold uppercase tracking-[.12em] text-slate-400">Order total</p><p className="mt-1 text-lg font-black text-slate-900">{activeChat.amount || "Not available"}</p></div>
                </div>

                <div>
                  <h3 className="text-[10px] font-extrabold uppercase tracking-[.12em] text-slate-400">Item</h3>
                  <div className="mt-2 flex items-center gap-3 rounded-2xl border border-slate-100 p-3">
                    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-50 to-rose-50 text-xl text-amber-700"><Icon name="box-seam" /></span>
                    <div className="min-w-0 flex-1"><p className="truncate text-xs font-extrabold text-slate-800">{activeChat.product || "Product details unavailable"}</p><p className="mt-1 text-[10px] text-slate-500">Order {activeChat.order || "number unavailable"}</p></div>
                    <p className="shrink-0 text-xs font-black text-slate-900">{activeChat.amount || "—"}</p>
                  </div>
                </div>

                <div>
                  <h3 className="text-[10px] font-extrabold uppercase tracking-[.12em] text-slate-400">Customer</h3>
                  <div className="mt-2 flex items-center gap-3 rounded-2xl border border-slate-100 p-3">
                    <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full text-[10px] font-extrabold", activeChat.color)}>{activeChat.initials}</span>
                    <div className="min-w-0"><p className="truncate text-xs font-extrabold text-slate-800">{activeChat.name}</p><p className="mt-1 text-[10px] text-slate-500">Customer · {activeChat.email || "Contact details not available"}</p></div>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3 text-[9px] leading-4 text-amber-900">
                  <Icon name="info-circle" className="mr-1.5" />Order data shown here is from the current chat preview. Connect the order API to load verified items, payment, and delivery information.
                </div>
                <button type="button" onClick={() => setShowOrderModal(false)} className="w-full rounded-xl bg-[#00a884] py-3 text-[10px] font-extrabold text-white transition hover:bg-[#008f72]">Done</button>
              </div>
            </section>
          </div>
        )}

        {showProfile && activeChat && (
          <div
            className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setShowProfile(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="chat-profile-title"
              className="chat-enter max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:max-w-md sm:rounded-3xl"
            >
              <div className="relative overflow-hidden bg-[#075e54] px-5 pb-6 pt-5 text-white sm:px-6">
                <button
                  type="button"
                  onClick={() => setShowProfile(false)}
                  aria-label="Close profile"
                  className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-xl text-white/80 transition hover:bg-white/10 hover:text-white"
                ><Icon name="x-lg" /></button>
                <p className="text-[9px] font-extrabold uppercase tracking-[.16em] text-emerald-100">Conversation profile</p>
                <div className="mt-5 flex items-center gap-4">
                  <span className={cx("grid h-16 w-16 shrink-0 place-items-center rounded-full border-4 border-white/20 text-lg font-black", activeChat.color)}>{activeChat.initials}</span>
                  <div className="min-w-0">
                    <h2 id="chat-profile-title" className="truncate text-lg font-black">{activeChat.name}</h2>
                    <p className="mt-1 text-[10px] text-emerald-50/80">{activeChat.roleLabel || "Customer"}</p>
                    <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[9px] font-semibold">
                      <span className={cx("h-1.5 w-1.5 rounded-full", activeChat.online ? "bg-emerald-300" : "bg-slate-300")} />
                      {activeChat.online ? "Online" : "Offline"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-4 p-5 sm:p-6">
                <div>
                  <h3 className="text-[9px] font-extrabold uppercase tracking-[.14em] text-slate-400">Contact information</h3>
                  <div className="mt-2 divide-y divide-slate-100 rounded-2xl border border-slate-100">
                    <div className="flex items-center gap-3 p-3">
                      <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-[#008f72]"><Icon name="person" /></span>
                      <div className="min-w-0 flex-1"><p className="text-[9px] text-slate-400">Name</p><p className="truncate text-[11px] font-bold text-slate-700">{activeChat.name}</p></div>
                    </div>
                    <div className="flex items-center gap-3 p-3">
                      <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-[#008f72]"><Icon name="envelope" /></span>
                      <div className="min-w-0 flex-1"><p className="text-[9px] text-slate-400">Email</p><p className="text-[11px] font-semibold text-slate-500">{activeChat.email || "Not shared"}</p></div>
                    </div>
                    <div className="flex items-center gap-3 p-3">
                      <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-[#008f72]"><Icon name="telephone" /></span>
                      <div className="min-w-0 flex-1"><p className="text-[9px] text-slate-400">Phone</p><p className="text-[11px] font-semibold text-slate-500">{activeChat.phone || "Not shared"}</p></div>
                    </div>
                    {activeChat.type === "customer" || !activeChat.type ? (
                      <>
                        <div className="flex items-center gap-3 p-3">
                          <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-[#008f72]"><Icon name="bag-check" /></span>
                          <div className="min-w-0 flex-1"><p className="text-[9px] text-slate-400">Recent order</p><p className="truncate text-[11px] font-bold text-slate-700">{activeChat.order || "No linked order"}</p></div>
                        </div>
                        {activeChat.product && <div className="flex items-center gap-3 p-3">
                          <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-[#008f72]"><Icon name="box-seam" /></span>
                          <div className="min-w-0 flex-1"><p className="text-[9px] text-slate-400">Product</p><p className="truncate text-[11px] font-semibold text-slate-700">{activeChat.product}</p></div>
                        </div>}
                      </>
                    ) : (
                      <div className="flex items-center gap-3 p-3">
                        <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-[#008f72]"><Icon name="chat-dots" /></span>
                        <div className="min-w-0 flex-1"><p className="text-[9px] text-slate-400">Connection</p><p className="text-[11px] font-semibold text-slate-700">{activeChat.inviteStatus === "incoming_pending" ? "Invitation received" : activeChat.inviteStatus === "outgoing_pending" ? "Invitation sent · awaiting response" : "Connected"}</p></div>
                      </div>
                    )}
                  </div>
                </div>
                <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[9px] leading-4 text-slate-500">
                  This is a local interface preview. Contact details are shown only when provided by the chat data.
                </p>
                <button type="button" onClick={() => setShowProfile(false)} className="w-full rounded-xl bg-[#00a884] py-3 text-[10px] font-extrabold text-white transition hover:bg-[#008f72]">Done</button>
              </div>
            </section>
          </div>
        )}

        {showNewChat && (
          <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowNewChat(false); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="new-chat-title" className="chat-enter max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-3xl sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div><p className="text-[10px] font-extrabold uppercase tracking-[.15em] text-[#008f72]">Send an invitation</p><h2 id="new-chat-title" className="mt-1 text-lg font-black text-slate-950">Who would you like to chat with?</h2><p className="mt-1 text-xs text-slate-500">They need to accept before you can message or call.</p></div>
                <button type="button" onClick={() => setShowNewChat(false)} aria-label="Close new chat dialog" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100"><Icon name="x-lg" /></button>
              </div>
              <div className="mt-5 space-y-2">
                {NEW_CHAT_CONTACTS.map((contact) => (
                  <button type="button" key={contact.name} onClick={() => startConversation(contact)} className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 p-3 text-left transition hover:border-amber-300 hover:bg-amber-50/50">
                    <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full text-[10px] font-extrabold", contact.color)}>{contact.initials}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-xs font-extrabold text-slate-800">{contact.name}</span><span className="mt-0.5 block text-[10px] text-slate-500">{contact.roleLabel}</span></span>
                    <span className="shrink-0 rounded-full bg-[#d9fdd3] px-2.5 py-1 text-[9px] font-bold text-[#075e54]">Send invite</span>
                  </button>
                ))}
              </div>
              <form onSubmit={createGroup} className="mt-5 rounded-2xl border border-fuchsia-100 bg-fuchsia-50/50 p-4">
                <div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-xl bg-fuchsia-100 text-fuchsia-700"><Icon name="people" /></span><div><h3 className="text-xs font-extrabold text-slate-800">Create a group chat</h3><p className="text-[9px] text-slate-500">Bring sellers and support together.</p></div></div>
                <label htmlFor="new-group-name" className="sr-only">Group name</label>
                <input id="new-group-name" value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder="Give your group a name" className="mt-3 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none focus:border-fuchsia-400 focus:ring-4 focus:ring-fuchsia-100" />
                <p className="mb-2 mt-3 text-[9px] font-bold text-slate-500">Choose at least 2 members</p>
                <div className="flex flex-wrap gap-2">
                  {NEW_CHAT_CONTACTS.filter((contact) => contact.type !== "customer").map((contact) => (
                    <button type="button" key={contact.name} onClick={() => toggleGroupMember(contact.name)} aria-pressed={selectedMembers.includes(contact.name)} className={cx("rounded-full border px-3 py-1.5 text-[9px] font-bold transition", selectedMembers.includes(contact.name) ? "border-fuchsia-500 bg-fuchsia-100 text-fuchsia-800" : "border-slate-200 bg-white text-slate-600 hover:border-fuchsia-300")}>{contact.name}</button>
                  ))}
                </div>
                <button type="submit" disabled={!groupName.trim() || selectedMembers.length < 2} className="mt-4 w-full rounded-xl bg-fuchsia-600 py-2.5 text-[10px] font-extrabold text-white transition hover:bg-fuchsia-700 disabled:cursor-not-allowed disabled:bg-slate-300">Create group ({selectedMembers.length} selected)</button>
              </form>
            </section>
          </div>
        )}

        {showCall && activeChat && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md">
            <section role="dialog" aria-modal="true" aria-labelledby="call-title" className="chat-enter w-full max-w-md overflow-hidden rounded-3xl bg-slate-900 text-white shadow-2xl">
              <div className="relative flex min-h-[420px] flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900 via-slate-900 to-slate-950 px-6 py-10 text-center">
                <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "radial-gradient(#cbd5e1 1px, transparent 1px)", backgroundSize: "24px 24px" }} />
                {showCall === "video" && <div className="absolute right-4 top-4 grid h-20 w-16 place-items-center rounded-2xl border border-white/20 bg-white/10 text-white/50 sm:h-24 sm:w-20"><Icon name="person-video" className="text-2xl" /><span className="mt-1 text-[8px]">Your preview</span></div>}
                <span className={cx("relative grid h-24 w-24 place-items-center rounded-full text-2xl font-black ring-8 ring-white/5", activeChat.color)}>{activeChat.initials}</span>
                <h2 id="call-title" className="relative mt-5 text-xl font-black">{activeChat.name}</h2>
                <p className="relative mt-2 text-xs text-slate-300">{showCall === "video" ? "Video call preview · Connecting…" : "Voice call preview · Connecting…"}</p>
                <span className="relative mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[9px] font-semibold text-slate-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />This is a local interface preview</span>
                <div className="relative mt-10 flex items-center gap-3">
                  <button type="button" onClick={() => setCallAudioEnabled((enabled) => !enabled)} aria-label={callAudioEnabled ? "Mute microphone" : "Unmute microphone"} className={cx("grid h-12 w-12 place-items-center rounded-full transition", callAudioEnabled ? "bg-white/10 hover:bg-white/20" : "bg-rose-600 hover:bg-rose-700")}><Icon name={callAudioEnabled ? "mic-fill" : "mic-mute-fill"} /></button>
                  {showCall === "video" && <button type="button" onClick={() => setCallVideoEnabled((enabled) => !enabled)} aria-label={callVideoEnabled ? "Turn camera off" : "Turn camera on"} className={cx("grid h-12 w-12 place-items-center rounded-full transition", callVideoEnabled ? "bg-white/10 hover:bg-white/20" : "bg-rose-600 hover:bg-rose-700")}><Icon name={callVideoEnabled ? "camera-video-fill" : "camera-video-off-fill"} /></button>}
                  <button type="button" onClick={() => { setShowCall(""); setCallAudioEnabled(true); setCallVideoEnabled(true); }} aria-label="End call" className="grid h-12 w-12 place-items-center rounded-full bg-rose-600 transition hover:bg-rose-700"><Icon name="telephone-x-fill" /></button>
                </div>
              </div>
              <div className="bg-slate-950 px-5 py-3 text-center text-[9px] text-slate-400">Calls require a connected calling service to reach other people.</div>
            </section>
          </div>
        )}

        {notice && (
          <div role="status" className="fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-[11px] font-semibold text-white shadow-xl">
            <Icon name="info-circle" className="text-amber-300" />{notice}
            <button type="button" onClick={() => setNotice("")} aria-label="Dismiss notification" className="ml-2 text-white/70 hover:text-white"><Icon name="x" /></button>
          </div>
        )}
      </div>
    </main>
  );
}

export default SellerChat;
