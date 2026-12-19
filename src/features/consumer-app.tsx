"use client";
import "../lib/api";
import { Select } from "./select";
// Sign-in options: Google only when the Supabase project has it enabled; Ethereum wallets only
// outside the Solana build (they cannot stake in Solana pools).
const evmSignIn = process.env.NEXT_PUBLIC_EVM_WALLETS === "1";
const walletBrowseLinks = () => {
  const here = encodeURIComponent(location.href), ref = encodeURIComponent(location.origin);
  return [
    { name: "Phantom", href: `https://phantom.app/ul/browse/${here}?ref=${ref}` },
    { name: "Solflare", href: `https://solflare.com/ul/v1/browse/${here}?ref=${ref}` },
  ];
};
import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useId,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  request,
  ConsumerError,
  type Catalog,
  type CatalogItem,
  type Group,
  type GroupDetail,
  type Profile,
  type WalletLink,
  type Draft,
  type MarketPool,
  type MarketParlay,
} from "@vertigo/consumer-contracts";
import { authConfigured, browserAuth, googleProviderEnabled } from "../lib/auth-browser";
import {
  PracticeExplore,
  PracticeGroup,
  PracticePredictions,
  PracticePreferences,
} from "./practice";
import { ParlayPanel, ParlayPredictions } from "./parlay";
import { GroupCare, Onboarding } from "./care";
import { AccountSettings } from "./account-settings";
import { SledgePools, SledgeReceipts } from "./sledge";
import { SharedParlays } from "./shared-parlays";
import { TransactionRecoveryProvider, PaymentRecovery } from "./transaction-recovery";
import { HostDashboard, PersonalSettlements } from "./operations-dashboard";
import { SledgeParlayReceipts, SledgeParlays } from "./sledge-parlays";
import { ExploreLive, JoinAndStake, MatchRoom } from "./sledge-live";
import { clearPredictionIntent, readPredictionIntent, savePredictionIntent, type PredictionIntent } from "../lib/prediction-intent";
import { entryFromHash, readEntry, storeEntry, inviteLink, type SocialEntry, type InviteDestination } from "../lib/social-entry";
import { SocialEntryScreen } from "./social-entry";
import { ActivityInbox, targetHref, AddressedInvites, useActivity } from "./activity";
import { GroupCompetitions } from "./group-competitions";
import { ParlayWorkshops } from "./parlay-workshops";
import { MatchdayHub } from "./matchday-hub";
import { SeasonStandings } from "./season-standings";
import { CommunityDirectoryView, GroupPreview, CopyGroupLink } from "./community";
import { PersonalPredictionStats } from "./prediction-stats";
import { StreamStudio, StreamViewer, useGroupStream } from "./sledge-stream";
import { ChatChannel, MatchRoomChannel } from "./chat";
import {
  ChannelSidebar,
  GENERAL,
  HomeSidebar,
  MembersPanel,
  ProductNav,
  Rail,
  UserPanel,
  navHash,
  parseNav,
  useChatHeads,
  type Channel,
  type Nav,
} from "./shell";
import { InterfaceIcon } from "./interface-icon";
import { eventPhoto, photoClass } from "./event-photo";
import {
  clearSolanaConnection,
  connectSolana,
  discoverSolanaWallets,
  linkSolanaWallet,
  loginSolana,
  solanaCluster,
  solanaConfigured,
  type SolanaSigner,
} from "../lib/solana-wallet";
import {
  discoverWallets,
  linkFundingWallet,
  loginWallet,
  mobileConfigured,
  mobileWallet,
  disconnectMobile,
  type WalletChoice,
  type Provider,
} from "../lib/wallet";

type MiniDraft = { id: string; name: string; revision: number };
type Invite = {
  id: string;
  expiresAt: string;
  maxUses: number;
  uses: number;
  revoked: boolean;
};
const post = <T,>(path: string, data: unknown = {}) =>
  request<T>(path, { method: "POST", body: JSON.stringify(data) });
const patch = <T,>(path: string, data: unknown) =>
  request<T>(path, { method: "PATCH", body: JSON.stringify(data) });
const errText = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong.";
const formData = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return new FormData(e.currentTarget);
};
const str = (f: FormData, k: string) => String(f.get(k) ?? "");
const initials = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase())
    .join("") || "V";
const date = (s: string) =>
  new Date(s).toLocaleDateString(undefined, { month: "short", day: "numeric" });
function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-symbol">◌</span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
const SheetStatus = createContext<{ error?: string; busy?: boolean }>({});
function Sheet({
  title,
  children,
  onClose,
  error,
  busy,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  error?: string;
  busy?: boolean;
}) {
  const status = useContext(SheetStatus);
  error ??= status.error;
  busy ??= status.busy;
  const ref = useRef<HTMLDialogElement>(null);
  const titleId=useId();
  useEffect(() => {
    const dialog = ref.current;
    const trigger=document.activeElement instanceof HTMLElement?document.activeElement:null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
      if(trigger?.isConnected) trigger.focus();
    };
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={titleId} onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
      <div className="sheet-header">
        <h2 id={titleId}>{title}</h2>
        <button className="icon" aria-label="Close" disabled={busy} onClick={onClose}>
          ×
        </button>
      </div>
      {error && (
        <p className="sheet-error" role="alert">
          {error}
        </p>
      )}
      {busy && (
        <p className="muted small" role="status">
          Working…
        </p>
      )}
      {children}
    </dialog>
  );
}
const categories = ["All", "Cricket", "Football", "Culture", "Technology"];
export function ConsumerApp({ practiceEnabled }: { practiceEnabled: boolean }) {
  // Where we are: home lists, a group channel, or a live pane. Mirrored in the URL hash.
  const [nav, setNav] = useState<Nav>({ view: "home" });
  const [receiptView,setReceiptView]=useState<"All"|"Needs you"|"In play"|"Finished">("All");
  const [navReady, setNavReady] = useState(false);
  const lastChannel = useRef<Record<string, Channel>>({});
  const routedOnLoad = useRef(false);
  const [drawer, setDrawer] = useState(false);
  const [googleSignIn, setGoogleSignIn] = useState(false);
  const [walletsLoading, setWalletsLoading] = useState(true);
  const [walletsError, setWalletsError] = useState("");
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const closeDrawer = useCallback(() => {
    setDrawer(false);
    menuToggleRef.current?.focus();
  }, []);
  useEffect(() => {
    if (!drawer) return;
    drawerRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      closeDrawer();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawer, closeDrawer]);
  const [showMembers, setShowMembers] = useState(false);
  useEffect(() => {
    if (!showMembers) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && window.innerWidth <= 1120 && !document.querySelector("dialog[open]")) setShowMembers(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showMembers]);
  // The host's studio stays mounted while they browse other channels, so the stream keeps going.
  const [studio, setStudio] = useState<{ group: GroupDetail } | null>(null);
  const [studioLive, setStudioLive] = useState<{ live: boolean; viewers: number } | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null),
    [checking, setChecking] = useState(true);
  const [catalog, setCatalog] = useState<Catalog | null>(null),
    [catalogError, setCatalogError] = useState("");
  const [category, setCategory] = useState("All"),
    [query, setQuery] = useState("");
  const [groups, setGroups] = useState<Group[]>([]),
    [groupsError, setGroupsError] = useState("");
  const [group, setGroup] = useState<GroupDetail | null>(null),
    [drafts, setDrafts] = useState<MiniDraft[]>([]),
    [draft, setDraft] = useState<Draft | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]),
    [newInvite, setNewInvite] = useState("");
  const [wallets, setWallets] = useState<WalletLink[]>([]);
  const activity = useActivity(profile?.id ?? null, nav.view === "activity");
  const [reviewFocus, setReviewFocus] = useState<string | null>(null);
  const [entry, setEntry] = useState<SocialEntry|null>(null);
  const [entryError,setEntryError]=useState("");
  const [inviteDestination,setInviteDestination]=useState<InviteDestination|undefined>();
  const entryAuto=useRef(false);
  const updateEntry=(next:SocialEntry|null)=>{ storeEntry(next);setEntry(next);setEntryError(""); };
  const discardEntry=()=>{entryAuto.current=false;sessionStorage.removeItem("sledge-entry-continue");updateEntry(null);};
  const [market, setMarket] = useState<CatalogItem | null>(null);
  const [moderationReason,setModerationReason]=useState("");
  const [marketGroupId, setMarketGroupId] = useState(""),
    [marketSide, setMarketSide] = useState<"yes" | "no">("yes");
  const [practiceLink, setPracticeLink] = useState<{
    groupId: string;
    roundId: string;
  } | null>(null);
  const [modal, setModal] = useState<
    "login" | "wallet" | "create-group" | "edit-group" | "invite" | "create-room" | null
  >(null);
  const [loginPrompt, setLoginPrompt] = useState("");
  const [predictionAfterLogin, setPredictionAfterLogin] = useState<Extract<PredictionIntent, { kind: "pool" }> | null>(null);
  const [choices, setChoices] = useState<WalletChoice[]>([]);
  const [solanaSigners, setSolanaSigners] = useState<SolanaSigner[]>([]);
  useEffect(() => (solanaConfigured ? discoverSolanaWallets(setSolanaSigners) : undefined), []);
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState<{
      kind: "error" | "success";
      text: string;
    } | null>(null);
  // Success notices clear themselves; errors stay until dismissed or replaced.
  useEffect(() => {
    if (!notice || notice.kind === "error") return;
    const t = window.setTimeout(() => setNotice((n) => (n === notice ? null : n)), 4500);
    return () => window.clearTimeout(t);
  }, [notice]);
  const authEpoch = useRef(0),
    groupEpoch = useRef(0),
    running = useRef(false),
    profileId = useRef<string | null>(null),
    authUserId = useRef<string | null>(null);
  const restoredWorkspace=useRef<string|null>(null);
  const clearPrivate = useCallback(() => {
    groupEpoch.current++;
    setGroup(null);
    setDraft(null);
    setReviewFocus(null);
    setDrafts([]);
    setInvites([]);
    setNewInvite("");
    setWallets([]);
    setGroups([]);
    setPredictionAfterLogin(null);
    restoredWorkspace.current=null;
  }, []);
  const refreshCatalog = useCallback(async () => {
    setCatalogError("");
    try {
      setCatalog(await request<Catalog>("/catalog"));
    } catch (e) {
      setCatalogError(errText(e));
    }
  }, []);
  const refreshGroups = useCallback(async () => {
    const epoch = authEpoch.current;
    setGroupsError("");
    try {
      const g = await request<Group[]>("/groups");
      if (epoch === authEpoch.current) setGroups(g);
    } catch (e) {
      if (epoch === authEpoch.current) setGroupsError(errText(e));
    }
  }, []);
  const refreshIdentity = useCallback(async () => {
    const epoch = ++authEpoch.current;
    setChecking(true);
    try {
      const p = await request<Profile>("/me");
      if (epoch === authEpoch.current) {
        if (profileId.current && profileId.current !== p.id) clearPrivate();
        profileId.current = p.id;
        setProfile(p);
      }
    } catch (e) {
      if (epoch === authEpoch.current) {
        profileId.current = null;
        setProfile(null);
        clearPrivate();
        if (
          !(e instanceof ConsumerError && e.code === "AUTH_REQUIRED") &&
          authConfigured
        )
          setNotice({ kind: "error", text: errText(e) });
      }
    } finally {
      if (epoch === authEpoch.current) setChecking(false);
    }
  }, [clearPrivate]);
  useEffect(() => {
    void refreshCatalog();
    void refreshIdentity();
    const groupReturn = sessionStorage.getItem("sledge-group-return");
    sessionStorage.removeItem("sledge-group-return");
    const routed = parseNav(location.hash) ?? (groupReturn ? parseNav(groupReturn) : null);
    if (routed) {
      routedOnLoad.current = true;
      setNav(routed);
    }
    if (window.innerWidth < 1120) setShowMembers(false);
    const hash = new URLSearchParams(location.hash.slice(1));
    const referral = hash.get("referral");
    if (referral && /^[a-f0-9]{24}$/.test(referral)) {
      sessionStorage.setItem("sledge-referral", referral);
      history.replaceState(null, "", location.pathname + location.search);
    }
    const incoming=entryFromHash(location.hash);
    const legacyInvite=sessionStorage.getItem("vertigo-invite");
    const legacyPool=sessionStorage.getItem("sledge-pool-link");
    const legacySlip=sessionStorage.getItem("sledge-slip-link");
    const legacyDraft=sessionStorage.getItem("vertigo-parlay-link");
    const legacy=legacyInvite?entryFromHash("#invite="+legacyInvite):legacyPool?entryFromHash("#pool="+legacyPool):legacySlip?entryFromHash("#slip="+legacySlip):legacyDraft?entryFromHash("#parlay="+legacyDraft):null;
    const savedEntry=incoming??readEntry()??legacy;
    if(savedEntry){
      if(incoming)sessionStorage.removeItem("sledge-entry-continue");
      storeEntry(savedEntry);setEntry(savedEntry);
      routedOnLoad.current=true;
      entryAuto.current=(savedEntry.kind!=="invite")||sessionStorage.getItem("sledge-entry-continue")==="1";
      history.replaceState(null,"",location.pathname+location.search);
    }
    for(const key of ["vertigo-invite","sledge-pool-link","sledge-slip-link","vertigo-parlay-link"])sessionStorage.removeItem(key);
    const sharedStream = hash.get("stream");
    if (sharedStream && /^[0-9a-f-]{36}$/i.test(sharedStream)) {
      history.replaceState(null, "", location.pathname + location.search);
      setNav({ view: "stream", streamId: sharedStream });
    }
    const sharedRound = hash.get("practice");
    if (sharedRound && /^[a-f0-9-]{36}\.[a-f0-9-]{36}$/i.test(sharedRound)) {
      sessionStorage.setItem("vertigo-practice-link", sharedRound);
      history.replaceState(null, "", location.pathname + location.search);
    }
    const savedRound = sessionStorage.getItem("vertigo-practice-link");
    if (savedRound) {
      const [groupId, roundId] = savedRound.split(".");
      if (groupId && roundId) setPracticeLink({ groupId, roundId });
    }
    if (new URLSearchParams(location.search).has("authError")) {
      setNotice({
        kind: "error",
        text: "Sign-in was not completed. Please try again.",
      });
      entryAuto.current=false;sessionStorage.removeItem("sledge-entry-continue");
      history.replaceState(null, "", location.pathname);
    }
    setNavReady(true);
    if (!authConfigured) return;
    const {
      data: { subscription },
    } = browserAuth().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        clearSolanaConnection();
        authEpoch.current++;
        authUserId.current = null;
        profileId.current = null;
        setProfile(null);
        clearPrivate();
        setChecking(false);
      } else if (event === "INITIAL_SESSION") {
        authUserId.current = session?.user.id ?? null;
      } else if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        const nextId = session?.user.id ?? null;
        if (nextId !== authUserId.current) {
          authUserId.current = nextId;
          authEpoch.current++;
          profileId.current = null;
          setProfile(null);
          clearPrivate();
          setChecking(true);
        }
        if (!profileId.current || event === "USER_UPDATED")
          window.setTimeout(() => void refreshIdentity(), 0);
      }
    });
    return () => subscription.unsubscribe();
  }, [refreshIdentity, refreshCatalog, clearPrivate]);
  useEffect(() => {
    if (!checking) void refreshGroups();
  }, [checking, profile?.id, refreshGroups]);
  useEffect(() => {
    if (!profile?.id) return;
    const code=sessionStorage.getItem("sledge-referral");
    if (!code) return;
    let alive=true;
    void post("/account/referral",{code}).then(()=>{
      if(!alive)return;
      sessionStorage.removeItem("sledge-referral");
      setNotice({kind:"success",text:"Referral credited. Welcome to Sledge!"});
    }).catch(e=>{
      if(!alive)return;
      if(e instanceof ConsumerError && ["INVALID_INPUT","CONFLICT","EXPIRED"].includes(e.code)){
        sessionStorage.removeItem("sledge-referral");
        setNotice({kind:"error",text:e.message});
      }
      // Keep pending attribution through rollout or transient API interruptions.
    });
    return ()=>{alive=false;};
  }, [profile?.id]);
  useEffect(() => discoverWallets(setChoices), []);
  const refreshGroup = useCallback(async (id: string, channel?: Channel) => {
    const epoch = ++groupEpoch.current;
    const detail = await request<GroupDetail>("/groups/" + id);
    if (epoch !== groupEpoch.current) return;
    setGroup(detail);
    setDraft(old=>detail.role&&old?.groupId===id?old:null);
    // Open the group, keeping the current channel when we are already in it.
    setNav((prev) =>
      channel
        ? { view: "group", groupId: id, channel }
        : prev.view === "group" && prev.groupId === id
          ? prev
          : { view: "group", groupId: id, channel: lastChannel.current[id] ?? GENERAL },
    );
    if (detail.role) {
      const list = await request<MiniDraft[]>("/groups/" + id + "/drafts");
      if (epoch === groupEpoch.current) setDrafts(list);
      if (detail.role === "owner" || detail.role === "host") {
        const links = await request<Invite[]>("/groups/" + id + "/invites");
        if (epoch === groupEpoch.current) setInvites(links);
      } else setInvites([]);
    } else {
      setDrafts([]);
      setInvites([]);
    }
  }, []);
  useEffect(()=>{
    if(checking||!profile||restoredWorkspace.current===profile.id)return;
    restoredWorkspace.current=profile.id;
    if(routedOnLoad.current||entry||practiceLink||readPredictionIntent()||sessionStorage.getItem("sledge-pool-link")||sessionStorage.getItem("sledge-slip-link"))return;
    const key="vertigo-workspace:"+profile.id;
    const saved=sessionStorage.getItem(key);
    if(!saved)return;
    const epoch=authEpoch.current;
    const groupVersion=groupEpoch.current;
    void (async()=>{
      try{
        const value=JSON.parse(saved) as {groupId?:string;draftId?:string};
        if(!value.groupId||!/^[a-f0-9-]{36}$/i.test(value.groupId))return;
        const detail=await request<GroupDetail>("/groups/"+value.groupId);
        if(!detail.role||epoch!==authEpoch.current)throw new Error("Previous workspace is no longer available.");
        let restored:Draft|null=null;
        if(value.draftId)try{restored=await request<Draft>("/drafts/"+value.draftId);}catch{/* revoked draft does not prevent group recovery */}
        if(epoch!==authEpoch.current||groupVersion!==groupEpoch.current)return;
        await refreshGroup(detail.id);
        if(epoch===authEpoch.current&&groupEpoch.current===groupVersion+1&&restored?.groupId===detail.id)setDraft(restored);
      }catch{sessionStorage.removeItem(key);}
    })();
  },[checking,profile?.id,entry,practiceLink,refreshGroup]);
  useEffect(()=>{
    if(profile&&group?.role&&nav.view==="group"&&nav.groupId===group.id)sessionStorage.setItem("vertigo-workspace:"+profile.id,JSON.stringify({groupId:group.id,draftId:draft?.groupId===group.id?draft.id:null}));
  },[profile?.id,group?.id,group?.role,draft?.id,nav]);
  useEffect(() => {
    if (!checking && profile && practiceLink) {
      sessionStorage.removeItem("vertigo-practice-link");
      void refreshGroup(practiceLink.groupId, { kind: "practice" }).catch((e) => {
        setPracticeLink(null);
        setNotice({ kind: "error", text: errText(e) });
      });
    }
  }, [checking, profile?.id, practiceLink, refreshGroup]);
  const run = async (action: () => Promise<unknown>, success?: string) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await action();
      if (success) setNotice({ kind: "success", text: success });
    } catch (e) {
      setNotice({ kind: "error", text: errText(e) });
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  const login = () => {
    setNotice(null);
    setLoginPrompt("");
    setModal("login");
  };
  const loginForPrediction = (intent: PredictionIntent) => {
    login();
    setLoginPrompt(intent.kind === "parlay"
      ? "Sign in to open this parlay."
      : intent.side
        ? `Sign in to continue with your ${intent.side === "yes" ? "Yes" : "No"} pick.`
        : "Sign in to open this pool.");
    try { savePredictionIntent(intent); } catch { /* Sign-in remains available if storage is disabled. */ }
  };
  const closeWalletSheet = () => {
    if (modal === "login") {
      clearPredictionIntent();
      setLoginPrompt("");
      entryAuto.current=false;sessionStorage.removeItem("sledge-entry-continue");
    }
    setModal(null);
  };
  const openGroupSheet = (sheet: "invite" | "edit-group" | "create-room") => {
    if (drawer) closeDrawer();
    if(sheet==="invite"){setInviteDestination(undefined);setNewInvite("");}
    setModal(sheet);
  };
  const go = (next: Nav) => {
    setReviewFocus(null);
    if(entry)discardEntry();
    clearPredictionIntent();setPredictionAfterLogin(null);
    setMarket(null);
    setModal(null);
    setDrawer(false);
    if (drawer) mainRef.current?.focus();
    if (next.view === "group") lastChannel.current[next.groupId] = next.channel;
    // Staking in a public group joins it, so refresh the rail when heading home or browsing.
    if (next.view === "discover" || next.view === "home") void refreshGroups();
    setNav(next);
  };
  const walletAction = (provider: Provider) =>
    run(async () => {
      if (modal === "wallet") {
        await linkFundingWallet(provider);
        setWallets(await request<WalletLink[]>("/wallets"));
        setModal(null);
        setNotice({ kind: "success", text: "Wallet ownership verified." });
      } else {
        await loginWallet(provider);
        await refreshIdentity();
        setModal(null);
      }
    });
  const verifySolanaLink = async (address: string) => {
    const links = await request<WalletLink[]>("/wallets");
    if (links.some((link) => link.namespace === "solana" && link.network === solanaCluster && link.address === address)) {
      setWallets(links);
      return;
    }
    const verified = await linkSolanaWallet();
    setWallets([...links.filter((link) => link.id !== verified.id), verified]);
    setWalletsError("");
    setWalletsLoading(false);
  };
  const solanaWalletAction = (signer: SolanaSigner) =>
    run(async () => {
      if (modal === "wallet") {
        const address = await connectSolana(signer);
        await verifySolanaLink(address);
        setModal(null);
        setNotice({ kind: "success", text: "Solana wallet linked." });
        return;
      }
      const address = await loginSolana(signer);
      await refreshIdentity();
      setModal(null);
      try {
        await verifySolanaLink(address);
        setNotice({ kind: "success", text: "Signed in with Solana. Wallet linked." });
      } catch (error) {
        setNotice({
          kind: "error",
          text: "Signed in, but your Solana wallet could not be linked. " +
            errText(error) + " Retry in Account → Funding wallets.",
        });
      }
    });
  const signOut = () =>
    run(async () => {
      const { error } = await browserAuth().auth.signOut({ scope: "local" });
      if (error) throw error;
      await disconnectMobile();
      authEpoch.current++;
      profileId.current = null;
      setProfile(null);
      clearPrivate();
      clearPredictionIntent();entryAuto.current=false;sessionStorage.removeItem("sledge-entry-continue");
      setNav({ view: "home" });
      setChecking(false);
      await refreshGroups();
    }, "Signed out.");
  const continueEntry=async (automatic=false)=>{
    if(!entry||busy||checking||running.current)return;
    if(!profile){
      if(automatic)return;
      entryAuto.current=true;sessionStorage.setItem("sledge-entry-continue","1");
      login();setLoginPrompt(entry.kind==="invite"?"Sign in to join your friends.":"Sign in to open the shared prediction.");
      return;
    }
    running.current=true;setBusy(true);setEntryError("");
    const current=entry, epoch=authEpoch.current;
    try{
      let gid:string;let target:InviteDestination|undefined;
      if(current.kind==="invite"){
        const accepted=await post<{id:string}>("/invites/"+encodeURIComponent(current.token)+"/accept");
        if(epoch!==authEpoch.current)return;
        gid=accepted.id;target=current.destination;
        const acceptedEntry={...current,joinedGroupId:gid};
        storeEntry(acceptedEntry);setEntry(acceptedEntry);
      }else if(current.kind==="draft"){gid=current.groupId;target={kind:"draft",id:current.id};}
      else{
        const route=current.kind==="pool"?"/markets/by-address/":"/markets/parlays/by-address/";
        const resolved=await request<{id:string;groupId:string}>(route+current.address);
        gid=resolved.groupId;target=current.kind==="pool"?{kind:"pool",id:resolved.id,side:current.side}:{kind:"parlay",id:resolved.id};
      }
      let detail=await request<GroupDetail>("/groups/"+gid);
      if(!detail.role){
        if(detail.visibility!=="public"||current.kind==="draft")throw new Error("Join this group with a valid invitation first.");
        if(automatic)return; // Opening a link does not silently join a public group.
        await post("/groups/"+gid+"/join");detail=await request<GroupDetail>("/groups/"+gid);
      }
      if(!detail.role||epoch!==authEpoch.current)throw new Error("Group access is required.");
      let channel:Channel=solanaConfigured?{kind:"matchdays"}:GENERAL;
      let pending:Extract<PredictionIntent,{kind:"pool"}>|null=null;
      let selectedDraft:Draft|null=null;
      if(target?.kind==="room"){
        if(!detail.rooms.some(r=>r.id===target!.id))throw new Error("That room doesn't belong to this group.");
        channel={kind:"matchdays",roomId:target.id};
      }else if(target?.kind==="pool"){
        const p=await request<MarketPool>("/pools/"+target.id);
        if(p.groupId!==gid)throw new Error("That prediction doesn't belong to this group.");
        channel=p.roomId?{kind:"matchdays",roomId:p.roomId}:{kind:"general"};
        pending={kind:"pool",poolId:p.id,groupId:gid,side:target.side};
      }else if(target?.kind==="parlay"){
        const p=await request<MarketParlay>("/parlays/"+target.id);
        if(p.groupId!==gid)throw new Error("That parlay doesn't belong to this group.");
        sessionStorage.setItem("sledge-host-market",JSON.stringify({groupId:gid,kind:"parlay",id:p.id}));
        channel={kind:"parlays"};
      }else if(target?.kind==="draft"){
        selectedDraft=await request<Draft>("/drafts/"+target.id);
        if(selectedDraft.groupId!==gid)throw new Error("That shared slip doesn't belong to this group.");
        channel={kind:"slips"};
      }
      if(epoch!==authEpoch.current)return;
      await refreshGroup(gid,channel);
      if(epoch!==authEpoch.current)return;
      if(selectedDraft){
        setDraft(selectedDraft);
        setReviewFocus(current.kind==="draft"&&current.focusReview?selectedDraft.id:null);
      }
      if(pending){savePredictionIntent(pending);setPredictionAfterLogin(pending);}
      discardEntry();await refreshGroups();
      if(current.kind==="invite")setNotice({kind:"success",text:"You're in. Make your first prediction."});
    }catch(e){if(epoch===authEpoch.current)setEntryError(errText(e));}
    finally{running.current=false;setBusy(false);}
  };
  useEffect(()=>{
    if(!entry||!profile||checking||busy||modal||!entryAuto.current)return;
    const userInitiated=sessionStorage.getItem("sledge-entry-continue")==="1";
    entryAuto.current=false;sessionStorage.removeItem("sledge-entry-continue");
    void continueEntry(!userInitiated&&entry.kind!=="invite");
    // The ref is consumed once; an error remains on the entry screen for explicit retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[entry,profile?.id,checking,busy,modal]);
  const canManage = group?.role === "owner" || group?.role === "host";
  const selectGroup = (id: string) => {
    setPracticeLink(null);
    setDraft(null);
    setModerationReason("");
    setNewInvite("");
    // Re-opening the group that is already loaded refreshes it (roles, rooms).
    if (group?.id === id) void run(() => refreshGroup(id));
    go({ view: "group", groupId: id, channel: lastChannel.current[id] ?? GENERAL });
  };
  const refreshCurrent = async () => {
    if (group) {
      await refreshGroup(group.id);
      await refreshGroups();
    }
  };
  const saveGroup = (e: FormEvent<HTMLFormElement>) => {
    const f = formData(e);
    void run(
      async () => {
        const data = {
          name: str(f, "name"),
          description: str(f, "description"),
          visibility: str(f, "visibility"),
        };
        if (modal === "edit-group" && group) {
          await patch("/groups/" + group.id, {
            ...data,
            version: group.version,
          });
          setModal(null);
          await refreshCurrent();
        } else {
          const result = await post<{ id: string }>("/groups", data);
          setModal(null);
          await refreshGroups();
          await refreshGroup(result.id);
        }
      },
      modal === "edit-group" ? "Group updated." : "Your group is ready.",
    );
  };
  const createDraft = (e: FormEvent<HTMLFormElement>) => {
    const f = formData(e);
    if (!group) return;
    void run(async () => {
      const r = await post<{ id: string }>("/drafts", {
        groupId: group.id,
        name: str(f, "name"),
      });
      await refreshCurrent();
      setDraft(await request<Draft>("/drafts/" + r.id));
    }, "Draft created.");
  };
  const startSingle = () => {
    if (
      !market ||
      !profile ||
      !practiceEnabled ||
      market.status !== "open" ||
      market.provenance !== "fixture"
    )
      return;
    const item = market;
    void run(async () => {
      let gid = marketGroupId;
      if (gid === "personal") {
        gid = (
          await post<{ id: string }>("/groups", {
            name: "Personal predictions",
            description: "My individual prediction slips.",
            visibility: "private",
          })
        ).id;
      }
      if (!gid) throw new Error("Choose a group or your personal workspace.");
      const created = await post<{ id: string }>("/drafts", {
        groupId: gid,
        name: item.title.slice(0, 80),
      });
      const d = await post<Draft>("/drafts/" + created.id + "/revisions", {
        revision: 1,
        picks: [
          {
            sourceId: item.sourceId,
            marketId: item.id,
            criteriaVersion: item.criteriaVersion,
            outcomeId: marketSide,
          },
        ],
      });
      setMarket(null);
      await refreshGroups();
      await refreshGroup(gid);
      setDraft(d);
    }, "Single prediction saved. Review it or invite friends.");
  };
  const editPick = (item: CatalogItem, outcome: "yes" | "no" | null) => {
    if (!draft) return;
    void run(async () => {
      const picks = draft.picks
        .filter((p) => p.marketId !== item.id || p.sourceId !== item.sourceId)
        .map(({ contributorId: _, ...p }) => p);
      if (outcome)
        picks.push({
          marketId: item.id,
          sourceId: item.sourceId,
          criteriaVersion: item.criteriaVersion,
          outcomeId: outcome,
        });
      setDraft(
        await post<Draft>("/drafts/" + draft.id + "/revisions", {
          revision: draft.revision,
          picks,
        }),
      );
      await refreshCurrent();
    }, "Draft saved.");
  };

  // ---------------------------------------------------------------- navigation side effects
  const openPublicParlay = useCallback(async (groupId: string, parlayId: string) => {
    await post("/groups/" + groupId + "/join");
    sessionStorage.setItem("sledge-open-slip", parlayId);
    await refreshGroup(groupId, { kind: "parlays" });
    await refreshGroups();
  }, [refreshGroup, refreshGroups]);
  useEffect(() => {
    if (!navReady || entry || !profile || checking || !solanaConfigured) return;
    const intent = readPredictionIntent();
    if (!intent) return;
    if (intent.kind === "pool") {
      if (intent.matchId) setNav({ view: "match", matchId: intent.matchId });
      setPredictionAfterLogin(intent);
    } else {
      void openPublicParlay(intent.groupId, intent.parlayId).then(clearPredictionIntent).catch((error) =>
        setNotice({ kind: "error", text: errText(error) }),
      );
    }
  }, [profile, checking, navReady, entry, openPublicParlay]);
  // Mirror navigation in the hash (no reloads: a reload would drop a local burner wallet).
  useEffect(() => {
    if (!navReady) return;
    const next = navHash(nav);
    if (location.hash !== next) history.pushState(null, "", next || location.pathname + location.search);
  }, [nav, navReady]);
  useEffect(() => {
    const onPop = () => {
      clearPredictionIntent();
      setMarket(null);
      setModal(null);
      setDrawer(false);
      setPredictionAfterLogin(null);
      const shared=entryFromHash(location.hash);storeEntry(shared);setEntry(shared);setEntryError("");entryAuto.current=!!shared&&shared.kind!=="invite";
      setNav(parseNav(location.hash) ?? { view: "home" });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // Load the group a route points at (first visit, back/forward, or after signing in).
  const groupLoad = useRef<string | null>(null);
  useEffect(() => {
    if (checking || nav.view !== "group" || group?.id === nav.groupId || groupLoad.current === nav.groupId) return;
    const id = nav.groupId;
    groupLoad.current = id;
    void refreshGroup(id)
      .catch((e) => {
        setNotice({ kind: "error", text: errText(e) });
        setNav({ view: "home" });
      })
      .finally(() => {
        if (groupLoad.current === id) groupLoad.current = null;
      });
  }, [checking, nav, group?.id, refreshGroup]);
  const reloadAccountWallets = useCallback(async () => {
    const epoch = authEpoch.current;
    setWalletsLoading(true);
    setWalletsError("");
    try {
      const links = await request<WalletLink[]>("/wallets");
      if (epoch === authEpoch.current) setWallets(links);
    } catch (error) {
      if (epoch === authEpoch.current) setWalletsError(errText(error));
    } finally {
      if (epoch === authEpoch.current) setWalletsLoading(false);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    if (modal === "login") void googleProviderEnabled(controller.signal).then((enabled) => {
      if (!controller.signal.aborted) setGoogleSignIn(enabled);
    }).catch(() => {
      if (!controller.signal.aborted) setGoogleSignIn(false);
    });
    return () => controller.abort();
  }, [modal]);
  useEffect(() => {
    if (!profile) return;
    if (nav.view === "account") void reloadAccountWallets();
  }, [nav.view, profile?.id]);
  // Keep the open group's members and rooms current (someone joins, a room is added).
  useEffect(() => {
    if (!profile || nav.view !== "group" || group?.id !== nav.groupId || !group.role) return;
    const id = group.id;
    const t = window.setInterval(() => {
      if (document.hidden) return;
      void request<GroupDetail>("/groups/" + id)
        .then((d) => setGroup((g) => (g?.id === id ? d : g)))
        .catch((e) => {
          if(e instanceof ConsumerError&&["NOT_FOUND","FORBIDDEN","AUTH_REQUIRED"].includes(e.code)){
            setGroup(g=>g?.id===id?null:g);setDraft(null);setDrafts([]);setInvites([]);
            setNav(n=>n.view==="group"&&n.groupId===id?{view:"home"}:n);
            setNotice({kind:"error",text:"You no longer have access to this group."});
          }
        });
    }, 20000);
    return () => window.clearInterval(t);
  }, [profile?.id, nav, group?.id, group?.role]);
  // A studio that never went live closes when the host leaves the stage.
  useEffect(() => {
    if (!studio || studioLive) return;
    if (!(nav.view === "group" && nav.groupId === studio.group.id && nav.channel.kind === "live")) setStudio(null);
  }, [nav, studio, studioLive]);

  const inGroup = nav.view === "group" ? nav : null;
  const shownGroup = inGroup && group?.id === inGroup.groupId ? group : null;
  const heads = useChatHeads(!!profile, shownGroup?.role ? shownGroup.id : null);
  const groupStream = useGroupStream(shownGroup?.role && profile && solanaConfigured ? shownGroup.id : null);
  const myGroups = groups.filter((g) => g.role);
  const unreadInbox = activity.unread;
  const joinGroup = (g: GroupDetail) =>
    profile
      ? void run(async () => {
          await post("/groups/" + g.id + "/join");
          await refreshGroup(g.id, solanaConfigured ? {kind:"matchdays"} : GENERAL);
          await refreshGroups();
        }, "Group joined.")
      : login();
  const reasonBody = () => (moderationReason.trim().length >= 3 ? { reason: moderationReason.trim() } : {});
  const changeRole = (userId: string, role: "host" | "member") => {
    if (!group) return;
    const g = group;
    void run(async () => {
      await post("/groups/" + g.id + "/members/" + userId + "/role", { role, ...reasonBody() });
      await refreshCurrent();
    }, "Role updated.");
  };
  const removeMember = (userId: string) => {
    if (!group || !window.confirm("Remove this member from the group?")) return;
    const g = group;
    void run(async () => {
      await post("/groups/" + g.id + "/members/" + userId + "/remove", reasonBody());
      await refreshCurrent();
    }, "Member removed.");
  };
  const channelNames: Record<Channel["kind"], string> = {
    general: "general",
    room: "room",
    pools: "pools",
    parlays: "parlays",
    live: "watch-along",
    settings: "Group settings",
    practice: "practice",
    slips: solanaConfigured ? "Shared slips" : "slips",
    host: "Host dashboard",
    matchdays: "Matchdays",
    standings: "Season standings",
    competitions: "Competitions",
    "parlay-proposals": "Parlay proposals",
  };
  const head = (() => {
    if (inGroup) {
      const c = inGroup.channel;
      const room = c.kind === "room" ? shownGroup?.rooms.find((r) => r.id === c.roomId) : undefined;
      return {
        icon: c.kind === "live" ? "▷" : c.kind === "settings" ? "⚙" : c.kind === "pools" ? "◎" : c.kind === "parlays" ? "▤" : "#",
        title: shownGroup && !shownGroup.role ? "Group preview" : room?.name ?? channelNames[c.kind],
        topic:
          c.kind === "general"
            ? shownGroup?.description
            : c.kind === "room"
              ? room?.description
              : c.kind === "pools"
                ? "Back Yes or No. Winners split the losing side. No house."
                : c.kind === "parlays"
                  ? "Pick every leg; tickets that hit split the pot."
                  : c.kind === "live"
                    ? "The host's camera or commentary, with quick bets"
                    : undefined,
      };
    }
    const titles: Record<Exclude<Nav["view"], "group">, { icon: string; title: string; topic?: string }> = {
      home: { icon: "◉", title: "Explore", topic: "Live streams, live matches and open pools from public groups" },
      discover: { icon: "◇", title: "Discover groups", topic: "Public groups you can join, and the ones you're in" },
      predictions: { icon: "◇", title: "My predictions", topic: "Your entries, results and receipts" },
      activity: { icon: "🔔", title: "Activity", topic: "Updates from your groups and predictions" },
      account: { icon: "⚙", title: "Account", topic: "Portfolio, profile and settings" },
      match: { icon: "🏏", title: "Live match" },
      stream: { icon: "🔴", title: "Live stream" },
    };
    return titles[nav.view as Exclude<Nav["view"], "group">];
  })();
  const membersAllowed = !!shownGroup?.role && !!inGroup && !["live", "settings"].includes(inGroup.channel.kind);
  const bleed =
    nav.view === "match" ||
    nav.view === "stream" ||
    (!!shownGroup && !!inGroup && ["general", "room", "live"].includes(inGroup.channel.kind) && !!profile);


  const onboarding = profile && (
    <Onboarding key={profile.id} profile={profile}
      onGroup={() => setModal("create-group")}
      onAccount={() => go({ view: "account" })}
      onExploreGroups={() => go({ view: "discover" })} />
  );
  const homeView = (
    <div className="pad home">
      {!solanaConfigured && (
        <section className="home-hero home-hero-preview">
          <div>
            <h2>Big calls. Better company.</h2>
            <p>Create a group, make predictions together and see how your picks play out.</p>
          </div>
          <button className="button primary" onClick={() => (profile ? setModal("create-group") : login())}>Create a group</button>
        </section>
      )}
      {!solanaConfigured && onboarding}
      {solanaConfigured && (
        <ExploreLive
          nextAction={activity.items.filter(item=>item.needsAction).slice(0,1).map(item=>{
            const href=item.target && item.target.kind!=="invite" ? targetHref(item.target) : null;
            return <a key={item.id} className="your-turn" href={href ? href+(item.target?.kind==="slip"?"&focus=review":"") : "/app#/activity"}>
              <small>Your turn · {item.kind}</small><b>{item.title}</b><span>Open →</span>
            </a>;
          })}
          key={"explore:" + (profile?.id ?? "guest")}
          profile={profile}
          onLogin={loginForPrediction}
          onCreateGroup={() => (profile ? setModal("create-group") : login())}
          onBrowseGroups={() => go({ view: "discover" })}
          onWatch={(streamId) => go({ view: "stream", streamId })}
          onRoom={(matchId) => go({ view: "match", matchId })}
          onOpenGroup={openPublicParlay}
          onboarding={onboarding}
        />
      )}
                {(practiceEnabled || !solanaConfigured) && (
                <>
                <section className="section-head">
                  <div>
                    <h2>Explore predictions</h2>
                    <p>Find an idea for your next group round.</p>
                  </div>
                  <span className="badge">
                    {catalog?.provenance === "live"
                      ? "Market catalog"
                      : "Sample catalog"}
                  </span>
                </section>
                <div className="filter-row">
                  <div className="chips" role="group" aria-label="Categories">
                    {[
                      ...new Set([
                        ...categories,
                        ...(catalog?.items.map((i) => i.category) ?? []),
                      ]),
                    ].map((c) => (
                      <button
                        className={"chip " + (category === c ? "selected" : "")}
                        key={c}
                        onClick={() => setCategory(c)}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <input
                    className="search"
                    placeholder="Search markets"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label="Search markets"
                  />
                </div>
                {catalogError ? (
                  <div className="callout">
                    <p>{catalogError}</p>
                    <button
                      className="button"
                      onClick={() => void refreshCatalog()}
                    >
                      Retry
                    </button>
                  </div>
                ) : !catalog ? (
                  <p className="muted">Loading markets…</p>
                ) : (
                  <>
                    <div className="catalog-meta">
                      <span>
                        {catalog.provenance === "fixture"
                          ? "Illustrative questions · no live trading"
                          : catalog.freshness === "stale"
                            ? "Source data is stale · read only"
                            : "Source data · read only"}
                      </span>
                      <span>
                        {catalog.provenance === "fixture"
                          ? "Fixture dated "
                          : "Updated "}
                        {date(catalog.asOf)}
                      </span>
                    </div>
                    <div className="market-grid">
                      {catalog.items
                        .filter(
                          (m) =>
                            (category === "All" || m.category === category) &&
                            m.title.toLowerCase().includes(query.toLowerCase()),
                        )
                        .map((m, i) => (
                          <button
                            key={m.sourceId + ":" + m.id}
                            className="market-card"
                            onClick={() => {
                              setMarket(m);
                              setMarketGroupId("");
                              setMarketSide("yes");
                            }}
                          >
                            <div className="spread">
                              <span className={"market-mark mark-" + (i % 4)}>
                                {m.category.slice(0, 2).toUpperCase()}
                              </span>
                              <span className="badge subtle">
                                {m.provenance === "fixture"
                                  ? "Sample"
                                  : m.sourceLabel}
                              </span>
                            </div>
                            <p className="eyebrow">{m.category}</p>
                            <h3>{m.title}</h3>
                            <div className="market-footer">
                              <span>
                                {m.status === "closed"
                                  ? m.provenance === "fixture"
                                    ? "Closed example"
                                    : "Closed"
                                  : "Closes " + date(m.closeAt)}
                              </span>
                              <span className="accent">Details →</span>
                            </div>
                          </button>
                        ))}
                    </div>
                    {!catalog.items.some(
                      (m) =>
                        (category === "All" || category === m.category) &&
                        m.title.toLowerCase().includes(query.toLowerCase()),
                    ) && (
                      <Empty title="No matching predictions">
                        Try another search or category.
                      </Empty>
                    )}
                  </>
                )}
                </>
                )}
                {practiceEnabled && (
                  <PracticeExplore
                    key={"practice:" + (profile?.id ?? "guest")}
                    profile={profile}
                    category={category}
                    query={query}
                    onOpen={(groupId, roundId) => {
                      setPracticeLink({ groupId, roundId });
                      if (!profile) {
                        sessionStorage.setItem(
                          "vertigo-practice-link",
                          groupId + "." + roundId,
                        );
                        login();
                      }
                    }}
                  />
                )}
    </div>
  );

  const discoverView = (
    <div className="pad groups-directory">
      <CommunityDirectoryView key={profile?.id ?? "guest"} signedIn={!!profile} groups={groups}
        onOpen={selectGroup} onCreate={()=>profile?setModal("create-group"):login()} onLogin={login}/>
    </div>
  );

  const settingsView = (group: GroupDetail) => (
    <div className="pad settings">
      <div className="group-heading">
        <span className="avatar large">{initials(group.name)}</span>
        <div>
          <span className="badge">{group.visibility === "private" ? "Invite-only" : "Open group"}</span>
          <h2>{group.name}</h2>
          <p>{group.description || "A space for your predictions."}</p>
          {group.visibility==="public"&&<CopyGroupLink id={group.id}/>}
        </div>
        {canManage && (
          <div className="actions">
            <button className="button" onClick={() => openGroupSheet("invite")}>
              Invite people
            </button>
            <button className="button ghost" onClick={() => setModal("edit-group")}>
              Edit
            </button>
          </div>
        )}
      </div>
      <div className="stats">
        <div>
          <strong>{group.members.length}</strong>
          <span>Members</span>
        </div>
        <div>
          <strong>{group.rooms.length}</strong>
          <span>Rooms</span>
        </div>
        <div>
          <strong>{group.teams.length}</strong>
          <span>Teams</span>
        </div>
      </div>
                            <div className="subsection">
                              <div className="spread">
                                <h3>Rooms</h3>
                                <span className="muted small">
                                  Rounds &amp; conversations
                                </span>
                              </div>
                              {group.rooms.map((room) => (
                                <div key={room.id}>
                                  <div className="list-row">
                                    <div>
                                      <b>{room.name}</b>
                                      <p>
                                        {room.description || "Prediction room"}
                                      </p>
                                    </div>
                                    <span className="badge">Room</span>
                                  </div>
                                  {canManage && (
                                    <details className="small">
                                      <summary>Edit room</summary>
                                      <form
                                        className="inline-form"
                                        onSubmit={(e) => {
                                          const f = formData(e);
                                          void run(async () => {
                                            await patch("/rooms/" + room.id, {
                                              name: str(f, "name"),
                                              description: str(
                                                f,
                                                "description",
                                              ),
                                              version: room.version,
                                            });
                                            await refreshCurrent();
                                          }, "Room updated.");
                                        }}
                                      >
                                        <input
                                          name="name"
                                          aria-label="Edit room name"
                                          defaultValue={room.name}
                                          required
                                        />
                                        <input
                                          name="description"
                                          aria-label="Edit room description"
                                          defaultValue={room.description}
                                        />
                                        <button
                                          className="button small"
                                          disabled={busy}
                                        >
                                          Save
                                        </button>
                                      </form>
                                    </details>
                                  )}
                                </div>
                              ))}
                              {!group.rooms.length && (
                                <p className="muted">
                                  Start with a matchday or weekend round.
                                </p>
                              )}
                              {canManage && (
                                <form
                                  className="inline-form"
                                  onSubmit={(e) => {
                                    const f = formData(e);
                                    void run(async () => {
                                      await post(
                                        "/groups/" + group.id + "/rooms",
                                        {
                                          name: str(f, "name"),
                                          description: str(f, "description"),
                                        },
                                      );
                                      await refreshCurrent();
                                    }, "Room created.");
                                  }}
                                >
                                  <input
                                    name="name"
                                    aria-label="Room name"
                                    placeholder="Room name"
                                    required
                                    maxLength={80}
                                  />
                                  <input
                                    name="description"
                                    aria-label="Room description"
                                    placeholder="Description (optional)"
                                    maxLength={500}
                                  />
                                  <button className="button" disabled={busy}>
                                    Add room
                                  </button>
                                </form>
                              )}
                            </div>
                            <div className="subsection">
                              <h3>Teams</h3>
                              {group.teams.map((t) => (
                                <div key={t.id} className="list-row">
                                  <div>
                                    <b>{t.name}</b>
                                    <p>
                                      {t.userIds
                                        .map(
                                          (id) =>
                                            group.members.find(
                                              (m) => m.userId === id,
                                            )?.displayName ?? "Member",
                                        )
                                        .join(", ") || "No players"}{" "}
                                      · roster v{t.version}
                                    </p>
                                  </div>
                                  <button
                                    className="button small"
                                    disabled={busy}
                                    onClick={() =>
                                      void run(async () => {
                                        await post(
                                          "/teams/" +
                                            t.id +
                                            "/members" +
                                            (t.userIds.includes(profile!.id)
                                              ? "/remove"
                                              : ""),
                                          {
                                            userId: profile!.id,
                                            version: t.version,
                                          },
                                        );
                                        await refreshCurrent();
                                      }, "Roster updated.")
                                    }
                                  >
                                    {t.userIds.includes(profile!.id)
                                      ? "Leave"
                                      : "Join team"}
                                  </button>
                                </div>
                              ))}
                              <form
                                className="inline-form"
                                onSubmit={(e) => {
                                  const f = formData(e);
                                  void run(async () => {
                                    await post(
                                      "/groups/" + group.id + "/teams",
                                      { name: str(f, "name") },
                                    );
                                    await refreshCurrent();
                                  }, "Team created.");
                                }}
                              >
                                <input
                                  name="name"
                                  aria-label="Team name"
                                  required
                                  placeholder="New team name"
                                  maxLength={80}
                                />
                                <button className="button" disabled={busy}>
                                  Create team
                                </button>
                              </form>
                            </div>
                            <div className="subsection">
                              <h3>Members</h3>
                              {canManage&&<label className="field"><span>Moderation reason (optional; recorded in host audit)</span><input maxLength={500} value={moderationReason} onChange={e=>setModerationReason(e.target.value)} placeholder="Why are you changing this member's access?"/></label>}
                              {group.members.map((m) => (
                                <div className="list-row" key={m.userId}>
                                  <div className="row">
                                    <span className="avatar mini">
                                      {initials(m.displayName)}
                                    </span>
                                    <div>
                                      <b>{m.displayName}</b>
                                      <p>{m.role}</p>
                                    </div>
                                  </div>
                                  <div className="actions">
                                    {group.role === "owner" &&
                                      m.role !== "owner" && (
                                        <button
                                          className="button small"
                                          disabled={busy}
                                          onClick={() =>
                                            void run(async () => {
                                              await post(
                                                "/groups/" +
                                                  group.id +
                                                  "/members/" +
                                                  m.userId +
                                                  "/role",
                                                {
                                                  role:
                                                    m.role === "host"
                                                      ? "member"
                                                      : "host",
                                                  ...(moderationReason.trim().length>=3?{reason:moderationReason.trim()}:{}),
                                                },
                                              );
                                              await refreshCurrent();
                                            }, "Role updated.")
                                          }
                                        >
                                          {m.role === "host"
                                            ? "Make member"
                                            : "Make host"}
                                        </button>
                                      )}
                                    {canManage &&
                                      m.role !== "owner" &&
                                      (group.role === "owner" ||
                                        m.role === "member") && (
                                        <button
                                          className="button ghost small"
                                          disabled={busy}
                                          onClick={() => {
                                            if (
                                              window.confirm(
                                                "Remove this member from the group?",
                                              )
                                            )
                                              void run(async () => {
                                                await post(
                                                  "/groups/" +
                                                    group.id +
                                                    "/members/" +
                                                    m.userId +
                                                    "/remove",
                                                  moderationReason.trim().length>=3?{reason:moderationReason.trim()}:{},
                                                );
                                                if (m.userId === profile?.id) {
                                                  setGroup(null);
                                                  setDraft(null);
                                                  await refreshGroups();
                                                } else await refreshCurrent();
                                              }, "Member removed.");
                                          }}
                                        >
                                          Remove
                                        </button>
                                      )}
                                  </div>
                                </div>
                              ))}
                            </div>
      {profile&&<GroupCare key={profile.id+":"+group.id} group={group} profile={profile}/>}
    </div>
  );

  const liveView = (group: GroupDetail) => {
    if (studio?.group.id === group.id) return null;
    const live = groupStream.live;
    const canHost = group.role === "owner" || group.role === "host";
    if (live)
      return (
        <>
          {canHost && profile && live.hostName === profile.displayName && (
            <div className="resume-bar">
              <span className="small muted">Hosting this stream? Pick up where you left off.</span>
              <button className="button small" onClick={() => setStudio({ group })}>
                Resume as host
              </button>
            </div>
          )}
          <StreamViewer key={live.id} id={live.id} variant="pane" profile={profile} onLogin={login} watchAlong={group.description} onClose={() => go({ view: "group", groupId: group.id, channel: GENERAL })} />
        </>
      );
    return (
      <div className="pad">
        <div className={"stage-photo" + photoClass(eventPhoto(`${group.name} ${group.description ?? ""}`, null, "watch"))}>
        <div className="stage-empty">
          <span className="stage-icon" aria-hidden="true">
            <InterfaceIcon name="play" />
          </span>
          <h2>{canHost ? "Go live for your group" : "No one is live right now"}</h2>
          <p className="muted">
            {canHost
              ? "Start a stream with your camera or commentary. Friends can chat and back live pools while they watch."
              : "Live streams appear here and in group chat."}
          </p>
          {canHost && (
            <button className="button primary" onClick={() => setStudio({ group })}>
              Go live
            </button>
          )}
        </div>
        </div>
      </div>
    );
  };

  const groupView = (group: GroupDetail, channel: Channel) => {
    if (!profile || !group.role)
      return <div className="pad"><GroupPreview key={group.id+":"+(profile?.id??"guest")} group={group}
        signedIn={!!profile} busy={busy} onJoin={()=>joinGroup(group)}
        onOpen={()=>go({view:"group",groupId:group.id,channel:{kind:"matchdays"}})}/></div>;
    const toParlays = () => go({ view: "group", groupId: group.id, channel: { kind: "parlays" } });
    const toMatchdays = () => go({ view: "group", groupId: group.id, channel: { kind: "matchdays" } });
    const toStandings = () => go({ view: "group", groupId: group.id, channel: { kind: "standings" } });
    const toPools = () => go({ view: "group", groupId: group.id, channel: { kind: "pools" } });
    const toLive = () => go({ view: "group", groupId: group.id, channel: { kind: "live" } });
    switch (channel.kind) {
      case "general":
        return (
          <ChatChannel
            key={"chat:" + group.id}
            group={group}
            profile={profile}
            roomId={null}
            channelName="general"
            topic={group.description}
            onJoin={() => joinGroup(group)}
            onOpenPools={toPools}
            onOpenParlays={toParlays}
            onSharedSlips={()=>go({view:"group",groupId:group.id,channel:{kind:"slips"}})}
            onWatch={toLive}
          />
        );
      case "room": {
        const room = group.rooms.find((r) => r.id === channel.roomId);
        if (!room)
          return (
            <div className="pad">
              <Empty title="Room not found">It may have been renamed or removed.</Empty>
            </div>
          );
        return (
          <MatchRoomChannel
            key={room.id}
            group={group}
            profile={profile}
            roomId={room.id}
            channelName={room.name}
            topic={room.description}
            onJoin={() => joinGroup(group)}
            onOpenParlays={toParlays}
            onSharedSlips={()=>go({view:"group",groupId:group.id,channel:{kind:"slips"}})}
            onWatch={toLive}
          />
        );
      }
      case "pools":
        return (
          <div className="pad">
            <SledgePools key={"sledge:" + profile.id + ":" + group.id} group={group} profile={profile} />
          </div>
        );
      case "parlays":
        return (
          <div className="pad">
            <SledgeParlays
              key={"parlays:" + profile.id + ":" + group.id}
              group={group}
              profile={profile}
              onSharedSlips={() => go({ view: "group", groupId: group.id, channel: { kind: "slips" } })}
              onProposals={()=>go({view:"group",groupId:group.id,channel:{kind:"parlay-proposals"}})}
            />
          </div>
        );
      case "parlay-proposals":
        return <div className="pad"><ParlayWorkshops key={group.id+":"+profile.id} group={group} viewer={profile.id}
          onParlay={id=>{sessionStorage.setItem("sledge-host-market",JSON.stringify({groupId:group.id,kind:"parlay",id}));toParlays();}}
          onSlips={(parlayId,name)=>{sessionStorage.setItem("sledge-shared-parlay-choice:"+profile.id+":"+group.id,JSON.stringify({parlayId,name}));go({view:"group",groupId:group.id,channel:{kind:"slips"}});}}/></div>;
      case "competitions":
        return <div className="pad"><GroupCompetitions key={group.id+":"+profile.id} group={group} viewer={profile.id}
          onRoom={roomId=>go({view:"group",groupId:group.id,channel:{kind:"matchdays",roomId}})}
          onMatchdays={toMatchdays}/></div>;
      case "live":
        return liveView(group);
      case "standings":
        return <div className="pad"><SeasonStandings key={group.id + ":" + profile.id} group={group} viewer={profile.id} onMatchdays={toMatchdays} /></div>;
      case "matchdays":
        return <div className="pad"><MatchdayHub key={group.id+":"+profile.id+":"+(channel.roomId??"all")} group={group} profile={profile} roomId={channel.roomId}
          onRoom={roomId=>go({view:"group",groupId:group.id,channel:{kind:"matchdays",roomId}})}
          onChat={roomId=>go({view:"group",groupId:group.id,channel:roomId?{kind:"room",roomId}:GENERAL})}
          onParlay={id=>{sessionStorage.setItem("sledge-host-market",JSON.stringify({groupId:group.id,kind:"parlay",id}));toParlays();}}
          onParlays={toParlays} onCompetitions={()=>go({view:"group",groupId:group.id,channel:{kind:"competitions"}})} onStandings={toStandings} onWatch={toLive} onSlips={()=>go({view:"group",groupId:group.id,channel:{kind:"slips"}})}
          onInvite={target=>{setInviteDestination(target);setNewInvite("");setModal("invite");}}
          onGroupRefresh={()=>void refreshGroup(group.id)} /></div>;
      case "host":
        return <div className="pad"><HostDashboard key={group.id} group={group} onOpen={item=>{
          sessionStorage.setItem("sledge-host-market",JSON.stringify({groupId:group.id,kind:item.kind,id:item.id}));
          go({view:"group",groupId:group.id,channel:{kind:item.kind==="pool"?"pools":"parlays"}});
        }}/></div>;
      case "settings":
        return settingsView(group);
      case "practice":
        return (
          <div className="pad">
            {practiceEnabled && (
              <PracticeGroup
                key={profile.id + ":" + group.id}
                group={group}
                profile={profile}
                initialRoundId={practiceLink?.groupId === group.id ? practiceLink.roundId : undefined}
              />
            )}
          </div>
        );
      case "slips":
        if (solanaConfigured) {
          return (
            <div className="pad">
              <SharedParlays
                key={profile.id + ":" + group.id}
                group={group}
                profile={profile}
                initialId={draft?.groupId === group.id ? draft.id : undefined}
                focusReviewId={reviewFocus ?? undefined}
                onParlays={(id) => {
                  if (id) sessionStorage.setItem("sledge-open-slip", id);
                  toParlays();
                }}
              />
            </div>
          );
        }
        return (
          <div className="pad">
                            {/* On-chain parlays replace the practice slips when Solana is configured. */}
                            {!solanaConfigured && (
                            <div className="subsection">
                              <h3>Collaborative slips</h3>
                              <p className="muted">
                                Build a selection together. These are saved
                                ideas, not financial orders.
                              </p>
                              {drafts.map((d) => (
                                <button
                                  className={
                                    "draft-row " +
                                    (draft?.id === d.id ? "current" : "")
                                  }
                                  key={d.id}
                                  onClick={() =>
                                    void run(async () =>
                                      setDraft(
                                        await request<Draft>("/drafts/" + d.id),
                                      ),
                                    )
                                  }
                                >
                                  <span>{d.name}</span>
                                  <span>Revision {d.revision} ›</span>
                                </button>
                              ))}
                              <form
                                className="inline-form"
                                onSubmit={createDraft}
                              >
                                <input
                                  name="name"
                                  aria-label="Draft name"
                                  required
                                  placeholder="New shared slip"
                                  maxLength={80}
                                />
                                <button className="button" disabled={busy}>
                                  Create slip
                                </button>
                              </form>
                              {draft && practiceEnabled && profile && (
                                <ParlayPanel
                                  key={profile.id + ":" + draft.id}
                                  draft={draft}
                                  group={group}
                                  profile={profile}
                                  catalog={catalog}
                                  onDraft={(d) => {
                                    setDraft(d);
                                    setDrafts((old) =>
                                      old.map((x) =>
                                        x.id === d.id
                                          ? {
                                              id: d.id,
                                              name: d.name,
                                              revision: d.revision,
                                            }
                                          : x,
                                      ),
                                    );
                                  }}
                                  onClose={() => setDraft(null)}
                                />
                              )}
                              {draft && !practiceEnabled && (
                                <div className="draft-panel">
                                  <div className="spread">
                                    <h3>{draft.name}</h3>
                                    <span className="badge">
                                      v{draft.revision}
                                    </span>
                                    <button
                                      className="icon"
                                      aria-label="Close draft"
                                      onClick={() => setDraft(null)}
                                    >
                                      ×
                                    </button>
                                  </div>
                                  <p className="muted small">
                                    Only the draft owner can add collaborators.
                                    Everyone edits their own selections.
                                  </p>
                                  {draft.ownerId === profile?.id && (
                                    <>
                                      <form
                                        className="inline-form"
                                        onSubmit={(e) => {
                                          const f = formData(e);
                                          void run(async () => {
                                            await post(
                                              "/drafts/" +
                                                draft.id +
                                                "/collaborators",
                                              { userId: str(f, "userId") },
                                            );
                                            setDraft(
                                              await request<Draft>(
                                                "/drafts/" + draft.id,
                                              ),
                                            );
                                          }, "Collaborator added.");
                                        }}
                                      >
                                        <Select

                                          name="userId"

                                          ariaLabel="Add collaborator"

                                          required

                                          placeholder="Group member"

                                          options={group.members

                                            .filter((m) =>
                                                m.userId !== profile?.id &&
                                                !draft.collaboratorIds.includes(
                                                  m.userId,
                                                ),)

                                            .map((m) => ({ value: m.userId, label: m.displayName }))}

                                        />
                                        <button
                                          className="button"
                                          disabled={busy}
                                        >
                                          Invite to draft
                                        </button>
                                      </form>
                                      {draft.collaboratorIds.map((userId) => (
                                        <div className="list-row" key={userId}>
                                          <span>
                                            {group.members.find(
                                              (m) => m.userId === userId,
                                            )?.displayName ?? "Collaborator"}
                                          </span>
                                          <button
                                            className="button small ghost"
                                            disabled={busy}
                                            onClick={() =>
                                              void run(async () => {
                                                await post(
                                                  "/drafts/" +
                                                    draft.id +
                                                    "/collaborators/remove",
                                                  { userId },
                                                );
                                                setDraft(
                                                  await request<Draft>(
                                                    "/drafts/" + draft.id,
                                                  ),
                                                );
                                              }, "Collaborator removed.")
                                            }
                                          >
                                            Remove access
                                          </button>
                                        </div>
                                      ))}
                                    </>
                                  )}
                                  {catalog?.items.map((item) => {
                                    const p = draft.picks.find(
                                      (x) =>
                                        x.marketId === item.id &&
                                        x.sourceId === item.sourceId,
                                    );
                                    const other =
                                      !!p && p.contributorId !== profile?.id;
                                    const removeAllowed =
                                      p &&
                                      (!other ||
                                        (draft.ownerId === profile?.id &&
                                          !draft.collaboratorIds.includes(
                                            p.contributorId,
                                          )));
                                    return (
                                      <div className="pick-row" key={item.id}>
                                        <div>
                                          <b>{item.title}</b>
                                          {p && (
                                            <small>
                                              {group.members.find(
                                                (m) =>
                                                  m.userId === p.contributorId,
                                              )?.displayName ??
                                                "Contributor"}{" "}
                                              · {p.outcomeId.toUpperCase()}
                                            </small>
                                          )}
                                        </div>
                                        <div className="actions">
                                          <button
                                            aria-pressed={
                                              p?.outcomeId === "yes"
                                            }
                                            className={
                                              "chip " +
                                              (p?.outcomeId === "yes"
                                                ? "selected"
                                                : "")
                                            }
                                            disabled={busy || other}
                                            onClick={() =>
                                              editPick(item, "yes")
                                            }
                                          >
                                            Yes
                                          </button>
                                          <button
                                            aria-pressed={p?.outcomeId === "no"}
                                            className={
                                              "chip " +
                                              (p?.outcomeId === "no"
                                                ? "selected"
                                                : "")
                                            }
                                            disabled={busy || other}
                                            onClick={() => editPick(item, "no")}
                                          >
                                            No
                                          </button>
                                          {removeAllowed && (
                                            <button
                                              className="icon"
                                              aria-label="Remove pick"
                                              disabled={busy}
                                              onClick={() =>
                                                editPick(item, null)
                                              }
                                            >
                                              ×
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                  <div className="callout muted small">
                                    {draft.picks.length} selections · Execution
                                    is not connected. Your changes do not commit
                                    funds.
                                  </div>
                                </div>
                              )}
                            </div>
                            )}
          </div>
        );
    }
  };

  const content = (() => {
    switch (nav.view) {
      case "home":
        return homeView;
      case "discover":
        return discoverView;
      case "predictions":
        if (!profile) return (
          <div className="pad my-picks">
            <header className="prediction-intro"><h2>My Predictions</h2></header>
            <section className="private-stub">
              <p>Sign in to see your picks, payouts and receipts.</p>
              <button className="button primary" onClick={login}>Sign in</button>
            </section>
          </div>
        );
        return (
          <div className="pad my-picks">
              <>
                <header className="prediction-intro">
                  <div>
                    <h2>My Predictions</h2>
                    <p>Follow your pools and parlays from the first pick to settlement.</p>
                  </div>
                  <button className="button" onClick={() => go({ view: "home" })}>
                    <InterfaceIcon name="explore" /> Explore pools
                  </button>
                </header>
                <div className="chips prediction-tabs" role="group" aria-label="Filter predictions">
                  {(["All","Needs you","In play","Finished"] as const).map(label=>
                    <button key={label} aria-pressed={receiptView===label} className={"chip"+(receiptView===label?" selected":"")} onClick={()=>setReceiptView(label)}>{label}</button>)}
                </div>
                {receiptView==="Needs you" && <>
                  <PaymentRecovery pendingOnly compact/>
                  {activity.items.filter(item=>item.needsAction).map(item=>{
                    const link=item.target && item.target.kind!=="invite"?targetHref(item.target):null;
                    return <a className="your-turn" key={item.id} href={link||"/app#/activity"}><small>{item.kind}</small><b>{item.title}</b><span>Review →</span></a>
                  })}
                  {!activity.items.some(item=>item.needsAction) && <p className="muted">{activity.error|| (activity.loading?"Checking activity…":"No requests waiting in Activity.")}</p>}
                </>}
                {receiptView==="All" && profile && solanaConfigured && <PersonalPredictionStats key={"stats:"+profile.id}/>}
                {(receiptView==="All"||receiptView==="Finished") && profile && solanaConfigured && <PersonalSettlements key={"settlement:"+profile.id} />}
                {receiptView !== "Needs you" && solanaConfigured && (
                  <div className="prediction-receipt-grid">
                    <SledgeReceipts filter={receiptView} key={"sledge-r:" + profile.id} />
                    <SledgeParlayReceipts filter={receiptView} key={"sledge-p:" + profile.id} />
                  </div>
                )}
                {profile && practiceEnabled ? (
                  <>
                    <ParlayPredictions
                      key={"parlay:" + profile.id}
                      profile={profile}
                      groups={groups}
                    />
                    <PracticePredictions
                      key={profile.id}
                      profile={profile}
                      groups={groups}
                      onGroups={() => go({ view: "discover" })}
                    />
                  </>
                ) : !solanaConfigured || !profile ? (
                  <div className="panel">
                    <Empty
                      title={
                        profile
                          ? "No positions connected yet"
                          : "Sign in to see your predictions"
                      }
                    >
                      {profile
                        ? "The financial and market execution modules are not connected to this foundation build."
                        : "Your receipts are private to your account."}
                    </Empty>
                    <div className="center">
                      {!profile ? (
                        <button className="button primary" onClick={login}>
                          Sign in
                        </button>
                      ) : (
                        <button
                          className="button"
                          onClick={() => go({ view: "discover" })}
                        >
                          Explore your groups
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}
              </>
          </div>
        );
      case "activity":
        return <div className="pad activity-page">
          {profile ? <ActivityInbox key={profile.id} activity={activity} onJoin={gid=>{
            go({view:"group",groupId:gid,channel:solanaConfigured?{kind:"matchdays"}:GENERAL});
            void refreshGroups();
          }}/> : (
            <section className="private-stub">
              <p>Sign in to see your activity.</p>
              <button className="button primary" onClick={login}>Sign in</button>
            </section>
          )}
          {profile&&solanaConfigured&&<div className="activity-recovery"><PaymentRecovery/></div>}
          {profile&&practiceEnabled&&<PracticePreferences key={profile.id} profile={profile}/>}
        </div>;
      case "account":
        return profile ? (
          <AccountSettings key={profile.id} profile={profile} wallets={wallets} busy={busy}
            walletsLoading={walletsLoading} walletsError={walletsError}
            onSave={(displayName) => void run(async () => setProfile(await patch<Profile>("/me", { displayName })), "Profile updated.")}
            onLink={() => { setNotice(null); setModal("wallet"); }}
            onUnlink={(id) => void run(async () => {
              await post("/wallets/" + id + "/revoke");
              await reloadAccountWallets();
            }, "Wallet unlinked.")}
            onRetry={() => void reloadAccountWallets()}
            onSignOut={signOut}
          />
        ) : (
          <div className="pad"><div className="panel"><Empty title="Sign in to manage your account" />
            <button className="button primary" onClick={login}>Sign in</button></div></div>
        );
      case "match":
        return <MatchRoom key={nav.matchId} id={nav.matchId} variant="pane" profile={profile} onLogin={loginForPrediction} onClose={() => go({ view: "home" })} />;
      case "stream":
        return <StreamViewer key={nav.streamId} id={nav.streamId} variant="pane" profile={profile} onLogin={login} onClose={() => go({ view: "home" })} />;
      case "group":
        return shownGroup ? groupView(shownGroup, nav.channel) : <p className="pad muted">Loading group…</p>;
    }
  })();

  return (
    <TransactionRecoveryProvider key={profile?.id ?? "guest"} accountId={solanaConfigured ? profile?.id ?? null : null}>
    <SheetStatus.Provider
      value={{
        error: notice?.kind === "error" ? notice.text : undefined,
        busy,
      }}
    >
      <div className={"dapp product-shell" + (inGroup && (!shownGroup || shownGroup.role) ? " group-workspace" : " open-workspace") + (nav.view === "home" ? " explore-workspace" : "") + (drawer ? " drawer-open" : "") + (membersAllowed && showMembers ? " with-members" : "")}>
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <ProductNav nav={nav} profile={profile} checking={checking} unread={unreadInbox} go={go} onLogin={login}
          onCreate={() => profile ? setModal("create-group") : login()} />
        <div className="nav-drawer" id="sledge-navigation" ref={drawerRef}>
          {!inGroup && <Rail
            groups={myGroups}
            currentGroupId={null}
            homeActive={nav.view === "home"}
            discoverActive={nav.view === "discover"}
            heads={heads.state}
            onHome={() => go({ view: "home" })}
            onDiscover={() => go({ view: "discover" })}
            onCreate={() => (profile ? setModal("create-group") : login())}
            onGroup={selectGroup}
          />}
          <aside className="side" aria-label={shownGroup ? shownGroup.name + " channels" : "Sledge"}>
            {inGroup ? (
              shownGroup ? (
                <ChannelSidebar
                  group={shownGroup}
                  channel={inGroup.channel}
                  live={groupStream.live}
                  studioLive={!!studioLive && studio?.group.id === shownGroup.id}
                  practiceEnabled={practiceEnabled}
                  onChannel={(channel) => go({ view: "group", groupId: shownGroup.id, channel })}
                  onGroups={() => go({ view: "discover" })}
                  onInvite={() => openGroupSheet("invite")}
                  onEdit={() => openGroupSheet("edit-group")}
                  onCreateRoom={() => openGroupSheet("create-room")}
                />
              ) : (
                <div className="side-scroll">
                  <header className="side-header">
                    <b>Loading…</b>
                  </header>
                </div>
              )
            ) : (
              <HomeSidebar nav={nav} signedIn={!!profile} unread={unreadInbox} go={go} practiceEnabled={practiceEnabled} />
            )}
            <UserPanel
              profile={profile}
              checking={checking}
              onLogin={login}
              onAccount={() => (profile ? go({ view: "account" }) : login())}
              liveBar={
                studioLive && studio
                  ? { viewers: studioLive.viewers, onReturn: () => go({ view: "group", groupId: studio.group.id, channel: { kind: "live" } }) }
                  : null
              }
            />
          </aside>
        </div>
        {drawer && <button className="drawer-scrim" aria-label="Close menu" onClick={closeDrawer} />}
        <main className="main" id="main-content" ref={mainRef} tabIndex={-1}>
          <header className="chan-header">
            <button
              ref={menuToggleRef}
              className="icon menu-toggle"
              aria-label="Open menu"
              aria-expanded={drawer}
              aria-controls="sledge-navigation"
              onClick={() => drawer ? closeDrawer() : setDrawer(true)}
            >
              <InterfaceIcon name="menu" />
            </button>
            <span className="chan-icon" aria-hidden>
              {head.icon}
            </span>
            <h1 className="chan-title">{head.title}</h1>
            {head.topic && <span className="chan-topic">{head.topic}</span>}
            <div className="chan-actions">
              <span className="badge release-label" title={solanaConfigured?"Test USDC only; no real funds":practiceEnabled?"Non-redeemable practice credits; no real funds":"Execution is not connected"}>{solanaConfigured?(solanaCluster==="localnet"?"Solana local test":"Solana devnet"):practiceEnabled?"Practice":"Read only"}</span>
              {membersAllowed && (
                <button className={"icon members-toggle" + (showMembers ? " on" : "")} aria-label="Toggle member list" aria-pressed={showMembers} title="Members" onClick={() => setShowMembers((v) => !v)}>
                  <InterfaceIcon name="groups" />
                </button>
              )}
            </div>
          </header>
          <div
            className={"chan-body" + (bleed ? " bleed" : "")}
            data-group-view={shownGroup?.role ? inGroup?.channel.kind : undefined}
          >
            {profile && solanaConfigured && nav.view !== "activity" && !(nav.view==="predictions" && receiptView==="Needs you") && <div className="ops-global-banner"><PaymentRecovery compact pendingOnly /></div>}
            {entry ? <SocialEntryScreen entry={entry} signedIn={!!profile} checking={checking} busy={busy} error={entryError} onContinue={()=>void continueEntry()} onDismiss={()=>{discardEntry();go({view:"home"});}} onChange={updateEntry}/> : content}
            {studio && profile && (
              <div className="studio-host" hidden={!(inGroup && inGroup.groupId === studio.group.id && inGroup.channel.kind === "live")}>
                <StreamStudio
                  key={"studio:" + studio.group.id}
                  variant="pane"
                  group={studio.group}
                  profile={profile}
                  onLive={setStudioLive}
                  onClose={() => {
                    setStudio(null);
                    setStudioLive(null);
                    void groupStream.reload();
                  }}
                />
              </div>
            )}
          </div>
        </main>
        {membersAllowed && showMembers && shownGroup && (
          <>
            <button className="members-scrim" aria-label="Close member list" onClick={() => setShowMembers(false)} />
            <MembersPanel group={shownGroup} profileId={profile?.id ?? null} busy={busy} onRole={changeRole} onRemove={removeMember} onClose={() => setShowMembers(false)} />
          </>
        )}
        {predictionAfterLogin && !entry && profile && !modal && !busy && (
          <JoinAndStake
            key={predictionAfterLogin.poolId}
            poolId={predictionAfterLogin.poolId}
            groupId={predictionAfterLogin.groupId}
            initialSide={predictionAfterLogin.side}
            initialAmount={predictionAfterLogin.amount}
            onDraftChange={(side,amount)=>{
              const draft={...predictionAfterLogin,side,amount};savePredictionIntent(draft);setPredictionAfterLogin(draft);
            }}
            profile={profile}
            join={!(group?.id===predictionAfterLogin.groupId&&group.role)}
            onClose={() => {
              const gid=predictionAfterLogin.groupId;clearPredictionIntent();setPredictionAfterLogin(null);
              if(group?.id!==gid&&!predictionAfterLogin.matchId)void request<GroupDetail>("/groups/"+gid).then(d=>{if(d.role)return refreshGroup(gid,solanaConfigured?{kind:"matchdays"}:GENERAL);}).catch(()=>{});
            }}
          />
        )}
        {(modal === "login" || modal === "wallet") && (
          <Sheet
            title={
              modal === "login" ? "Welcome to Sledge" : "Link a funding wallet"
            }
            onClose={closeWalletSheet}
          >
            <p className="muted">
              {modal === "login"
                ? loginPrompt || (googleSignIn ? "Join with Google or your preferred wallet." : "Sign in with your Solana wallet. You never need SOL.")
                : "Choose a supported wallet and sign a non-spending ownership message."}
            </p>
            {!authConfigured && (
              <p className="callout">
                Sign-in configuration is required before connecting.
              </p>
            )}
            {modal === "login" && googleSignIn && (
              <button
                className="button login-button"
                disabled={!authConfigured || busy}
                onClick={() =>
                  void run(async () => {
                    if(nav.view==="group")sessionStorage.setItem("sledge-group-return",navHash(nav));
                    const { error } = await browserAuth().auth.signInWithOAuth({
                      provider: "google",
                      options: {
                        redirectTo: location.origin + "/auth/callback",
                      },
                    });
                    if (error) throw error;
                  })
                }
              >
                <span className="google-mark">G</span> Continue with Google{" "}
                <span>→</span>
              </button>
            )}
            {solanaConfigured && (
              <>
                <div className="divider">{modal === "login" ? "Sign in with Solana" : "Link a Solana wallet"}</div>
                {modal === "login" && solanaSigners.length > 0 && (
                  <p className="muted small">A new wallet may ask for a second signature to link it for staking. Neither signature spends funds.</p>
                )}
                {solanaSigners.map((signer) => (
                  <button
                    className="button login-button"
                    key={"sol:" + signer.name}
                    disabled={!authConfigured || busy}
                    onClick={() => void solanaWalletAction(signer)}
                  >
                    {signer.icon ? (
                      <img src={signer.icon} alt="" width={20} height={20} />
                    ) : (
                      <span>◎</span>
                    )}
                    {signer.name}
                    <span>→</span>
                  </button>
                ))}
                {!solanaSigners.length && (
                  <>
                    <p className="muted small">
                      No Solana wallet in this browser. On a phone, open Sledge inside your wallet app; on a computer, install Phantom or Solflare and switch it to {solanaCluster}.
                    </p>
                    {walletBrowseLinks().map((w) => (
                      <a key={w.name} className="button login-button" href={w.href} rel="noopener">
                        <span>◎</span>
                        Open in {w.name}
                        <span>↗</span>
                      </a>
                    ))}
                  </>
                )}
              </>
            )}
            {(evmSignIn || !solanaConfigured) && (
              <>
            <div className="divider">Ethereum wallets</div>
            {choices.map((w) => (
              <button
                className="button login-button"
                key={w.id}
                disabled={!authConfigured || busy}
                onClick={() => walletAction(w.provider)}
              >
                <span>◈</span>
                {w.name}
                <span>→</span>
              </button>
            ))}
            {!choices.length && (
              <p className="muted small">No browser wallets detected.</p>
            )}
            {mobileConfigured && (
            <button
              className="button login-button"
              disabled={!authConfigured || busy}
              onClick={() =>
                void run(async () => {
                  const provider = await mobileWallet();
                  if (modal === "wallet") {
                    await linkFundingWallet(provider);
                    setWallets(await request<WalletLink[]>("/wallets"));
                  } else {
                    await loginWallet(provider);
                    await refreshIdentity();
                  }
                  setModal(null);
                })
              }
            >
              Connect mobile Ethereum wallet <span>↗</span>
            </button>
            )}
              </>
            )}
          </Sheet>
        )}
        {(modal === "create-group" || modal === "edit-group") && (
          <Sheet
            title={modal === "edit-group" ? "Edit group" : "Create a group"}
            onClose={() => setModal(null)}
          >
            <p className="muted">
              Make a space for friends, matches and shared predictions.
            </p>
            <form onSubmit={saveGroup}>
              <Field label="Group name">
                <input
                  required
                  name="name"
                  placeholder="e.g. The Weekend XI"
                  minLength={2}
                  maxLength={80}
                  defaultValue={modal === "edit-group" ? group?.name : ""}
                />
              </Field>
              <Field label="Description">
                <textarea
                  name="description"
                  placeholder="What brings everyone together?"
                  maxLength={500}
                  defaultValue={
                    modal === "edit-group" ? group?.description : ""
                  }
                />
              </Field>
              <fieldset className="visibility-options" disabled={modal === "edit-group" && group?.role !== "owner"}>
                <legend>Who can join?</legend>
                <label>
                  <input type="radio" name="visibility" value="private" defaultChecked={modal !== "edit-group" || group?.visibility === "private"} required />
                  <span><b>Invite-only</b><small>Only people with an invitation can join.</small></span>
                </label>
                <label>
                  <input type="radio" name="visibility" value="public" defaultChecked={modal === "edit-group" && group?.visibility === "public"} />
                  <span><b>Public</b><small>Anyone can find your group and join.</small></span>
                </label>
              </fieldset>
                {modal === "edit-group" && group?.role !== "owner" && (
                  <input
                    type="hidden"
                    name="visibility"
                    value={group?.visibility}
                  />
                )}
              <button className="button primary wide" disabled={busy}>
                {busy
                  ? "Saving…"
                  : modal === "edit-group"
                    ? "Save changes"
                    : "Create group"}
              </button>
            </form>
          </Sheet>
        )}
        {modal === "invite" && group && (
          <Sheet title="Invite people" onClose={() => setModal(null)}>
                            {canManage && (
                              <div className="subsection">
                                <h3>Invite friends</h3>
                                <p className="muted">
                                  {inviteDestination ? "Invite friends straight to this "+(inviteDestination.kind==="room"?"matchday":inviteDestination.kind==="pool"?"prediction":inviteDestination.kind==="parlay"?"parlay":"shared slip")+". Group access is checked first." : "Create a private invitation to your group. Choose when it expires and how many friends can use it."}
                                </p>
                                <form
                                  className="inline-form"
                                  onSubmit={(e) => {
                                    const f = formData(e);
                                    void run(async () => {
                                      const r = await post<{ token: string }>(
                                        "/groups/" + group.id + "/invites",
                                        {
                                          hours: Number(f.get("hours")),
                                          maxUses: Number(f.get("uses")),
                                        },
                                      );
                                      setNewInvite(
                                        inviteLink(location.origin,r.token,inviteDestination),
                                      );
                                      await refreshCurrent();
                                    }, "Invite created.");
                                  }}
                                >
                                  <Select
                                    name="hours"
                                    ariaLabel="Invite expiration"
                                    defaultValue="24"
                                    options={[
                                      { value: "24", label: "Expires in 24 hours" },
                                      { value: "72", label: "Expires in 3 days" },
                                      { value: "168", label: "Expires in 7 days" },
                                    ]}
                                  />
                                  <input
                                    name="uses"
                                    type="number"
                                    min="1"
                                    max="50"
                                    defaultValue="5"
                                    aria-label="Maximum invite uses"
                                  />
                                  <button
                                    className="button primary"
                                    disabled={busy}
                                  >
                                    Generate invite
                                  </button>
                                </form>
                                {newInvite && (
                                  <div className="invite-link">
                                    <input
                                      readOnly
                                      value={newInvite}
                                      aria-label="Invitation link"
                                      onFocus={(e) => e.target.select()}
                                    />
                                    <button
                                      className="button"
                                      onClick={() =>
                                        void run(async () => {
                                          await navigator.clipboard.writeText(
                                            newInvite,
                                          );
                                        }, "Link copied.")
                                      }
                                    >
                                      Copy
                                    </button>
                                    <a
                                      className="button"
                                      href={`https://wa.me/?text=${encodeURIComponent("Join my Sledge group: " + newInvite)}`}
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      WhatsApp
                                    </a>
                                  </div>
                                )}
                                {invites.map((i) => (
                                  <div key={i.id} className="list-row">
                                    <div>
                                      <b>
                                        {i.revoked
                                          ? "Revoked invitation"
                                          : "Invitation"}
                                      </b>
                                      <p>
                                        {i.uses}/{i.maxUses} used · expires{" "}
                                        {date(i.expiresAt)}
                                      </p>
                                    </div>
                                    {!i.revoked && (
                                      <button
                                        className="button ghost small"
                                        disabled={busy}
                                        onClick={() =>
                                          void run(async () => {
                                            await post(
                                              "/invites/" + i.id + "/revoke",
                                              moderationReason.trim().length>=3?{reason:moderationReason.trim()}:{},
                                            );
                                            setNewInvite("");
                                            await refreshCurrent();
                                          }, "Invite revoked.")
                                        }
                                      >
                                        Revoke
                                      </button>
                                    )}
                                  </div>
                                ))}
                                <AddressedInvites key={group.id} groupId={group.id}/>
                              </div>
                            )}
          </Sheet>
        )}
        {modal === "create-room" && group && (
          <Sheet title="Create room" onClose={() => setModal(null)}>
            <p className="muted">Rooms are channels for a match, a weekend or a running joke. Each gets its own chat and pools.</p>
            <form
              onSubmit={(e) => {
                const f = formData(e);
                const g = group;
                const name = str(f, "name");
                void run(async () => {
                  const room = await post<{ id: string }>("/groups/" + g.id + "/rooms", { name, description: str(f, "description") });
                  await refreshCurrent();
                  go({ view: "group", groupId: g.id, channel: { kind: "room", roomId: room.id } });
                }, "Room created.");
              }}
            >
              <Field label="Room name">
                <input name="name" required maxLength={80} placeholder="e.g. final-over" />
              </Field>
              <Field label="Description">
                <input name="description" maxLength={500} placeholder="What's this room for?" />
              </Field>
              <button className="button primary wide" disabled={busy}>
                {busy ? "Creating…" : "Create room"}
              </button>
            </form>
          </Sheet>
        )}
        {market && (
          <Sheet title={market.title} onClose={() => setMarket(null)}>
            <span className="badge">
              {market.category} · {market.sourceLabel}
            </span>
            <p>{market.description}</p>
            {market.sourceUrl && (
              <a
                href={market.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="button"
              >
                View original market ↗
              </a>
            )}
            <div className="callout">
              {market.provenance === "fixture"
                ? "This is a fixture, not a live source or executable quote."
                : "Market terms are shown for discovery. Execution is not connected."}
            </div>
            <p className="muted">
              {market.provenance === "fixture"
                ? "Start an individual slip or combine this selection with others."
                : "Create a group to start collecting your predictions."}
            </p>
            {market.provenance === "fixture" &&
              market.status === "open" &&
              practiceEnabled &&
              profile && (
                <>
                  <div className="actions">
                    <button
                      className={
                        "chip " + (marketSide === "yes" ? "selected" : "")
                      }
                      aria-pressed={marketSide === "yes"}
                      onClick={() => setMarketSide("yes")}
                    >
                      Yes
                    </button>
                    <button
                      className={
                        "chip " + (marketSide === "no" ? "selected" : "")
                      }
                      aria-pressed={marketSide === "no"}
                      onClick={() => setMarketSide("no")}
                    >
                      No
                    </button>
                  </div>
                  <Field label="Save to group">
                    <Select
                      value={marketGroupId || null}
                      onChange={setMarketGroupId}
                      placeholder="Choose workspace"
                      options={[
                        ...groups.filter((g) => g.role).map((g) => ({ value: g.id, label: g.name })),
                        { value: "personal", label: "Create private personal workspace" },
                      ]}
                    />
                  </Field>
                  <button
                    className="button primary wide"
                    disabled={busy || !marketGroupId}
                    onClick={startSingle}
                  >
                    Build single prediction
                  </button>
                </>
              )}
            <button
              className="button primary wide"
              onClick={() => {
                setMarket(null);
                profile ? go({ view: "discover" }) : login();
              }}
            >
              Find a group
            </button>
          </Sheet>
        )}
        <div className="notice-stack">
          {busy && (
            <div className="busy" role="status">
              Working…
            </div>
          )}
          {notice && !(modal && notice.kind === "error") && (
            <div
              key={notice.text}
              className={"toast " + notice.kind}
              role={notice.kind === "error" ? "alert" : "status"}
            >
              <span>{notice.kind === "error" ? "!" : "✓"}</span>
              <div>{notice.text}</div>
              <button
                className="icon"
                aria-label="Dismiss notification"
                onClick={() => setNotice(null)}
              >
                ×
              </button>
            </div>
          )}
        </div>
      </div>
    </SheetStatus.Provider>
    </TransactionRecoveryProvider>
  );
}
