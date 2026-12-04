"use client";
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Bell, Camera, Check, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, ClipboardList, Clock3, Droplets, FileWarning, ImagePlus, LayoutDashboard, LogOut, Menu, Moon, PackageCheck, Plus, Search, Settings, ShieldCheck, Shirt, Sparkles, Sun, Trash2, WashingMachine, X, } from "lucide-react";
import QRCode from "qrcode";
import { Html5Qrcode } from "html5-qrcode";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { disputeSchema, loginSchema, requestSchema, registerSchema, validateRequestSchedule, } from "@/lib/validation";
const stages = ["REQUESTED", "COLLECTED", "WASHING", "DRYING", "READY", "DELIVERED"];
const stageLabels = {
    REQUESTED: "Request placed", COLLECTED: "Collected", WASHING: "Washing", DRYING: "Drying", READY: "Ready for pickup", DELIVERED: "Delivered",
};
const stageHints = {
    REQUESTED: "Your collection is scheduled.", COLLECTED: "Your tagged bag is at the laundry desk.", WASHING: "Your clothes are in the wash.",
    DRYING: "Freshly washed and drying now.", READY: "All set. Pick up at the laundry desk.", DELIVERED: "Handed back to you.",
};
async function api(url, init) {
    const isMultipart = typeof FormData !== "undefined" && init?.body instanceof FormData;
    const response = await fetch(url, {
        ...init,
        headers: {
            ...(isMultipart ? {} : { "Content-Type": "application/json" }),
            ...init?.headers,
        },
    }); 
    const responseText = await response.text();
    let data = null;
    if (responseText) {
        try {
            data = JSON.parse(responseText);
        }
        catch {
            throw new Error(`Server returned an invalid response (${response.status}).`);
        }
    }
    if (!response.ok) {
        const error = new Error(data?.error || `Request failed with status ${response.status}.`);
        error.code = data?.code;
        error.status = response.status;
        error.data = data;
        throw error;
    }
    return data ?? {};
}
async function uploadLaundryPhotos(requestId, files, photoType) {
    const form = new FormData();
    files.forEach((file) => form.append("photos", file));
    return api(`/api/requests/${requestId}/photos?type=${photoType}`, { method: "POST", body: form });
}
function dateLabel(value, withTime = false) {
    return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}) }).format(new Date(value));
}
function itemList(value) {
    try {
        return JSON.parse(value);
    }
    catch {
        return [];
    }
}
function quantityLabel(request) {
    return itemList(request.items).reduce((total, item) => total + item.quantity, 0);
}
function displayDateTimeOffset(hours) {
    const date = new Date(Date.now() + hours * 60 * 60 * 1000);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
}
function localDateTimeValue(value) {
    if (!value)
        return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime()))
        return "";
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
}
function statusTone(status) {
    if (status === "READY" || status === "DELIVERED" || status === "RESOLVED")
        return "green";
    if (status === "OPEN" || status === "REQUESTED")
        return "amber";
    return "blue";
}
function Badge({ children, tone = "blue" }) {
    return <span className={`badge badge-${tone}`}><i />{children}</span>;
}
export default function LaundryDashboard({ landing: Landing = null }) {
    const queryClient = useQueryClient();
    const [tab, setTab] = useState("overview");
    const [modal, setModal] = useState(null);
    const [detailRequest, setDetailRequest] = useState(null);
    const [notice, setNotice] = useState("");
    const [mobileNav, setMobileNav] = useState(false);
    const [showLanding, setShowLanding] = useState(true);
    const [theme, setTheme] = useState("day");
    const [notificationOpen, setNotificationOpen] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const requestStateRef = useRef(new Map());
    const notificationsReadyRef = useRef(false);
    useEffect(() => {
        const savedTheme = window.localStorage.getItem("washday-landing-theme");
        if (savedTheme === "night" || savedTheme === "day")
            setTheme(savedTheme);
    }, []);
    useEffect(() => { window.localStorage.setItem("washday-landing-theme", theme); }, [theme]);
    const session = useQuery({ queryKey: ["session"], queryFn: () => api("/api/auth/session"), retry: false });
    const user = session.data?.user ?? null;
    useEffect(() => {
        const handleHistoryChange = () => {
            setShowLanding(window.location.hash !== "#login");
        };
        handleHistoryChange();
        window.addEventListener("popstate", handleHistoryChange);
        window.addEventListener("hashchange", handleHistoryChange);
        return () => {
            window.removeEventListener("popstate", handleHistoryChange);
            window.removeEventListener("hashchange", handleHistoryChange);
        };
    }, []);
    const openLogin = () => {
        if (window.location.hash !== "#login")
            window.history.pushState({ washdayScreen: "login" }, "", "#login");
        setShowLanding(false);
    };
    const returnToLanding = () => {
        setShowLanding(true);
        if (window.location.hash === "#login")
            window.history.back();
    };
    const requestsQuery = useQuery({ queryKey: ["requests", user?.id], queryFn: () => api("/api/requests"), enabled: !!user, refetchInterval: user ? 5000 : false, refetchIntervalInBackground: true });
    const requests = requestsQuery.data ?? [];
    useEffect(() => {
        if (!user) {
            requestStateRef.current = new Map();
            notificationsReadyRef.current = false;
            return;
        }
        const previous = requestStateRef.current;
        const next = new Map();
        const freshNotifications = [];
        requests.forEach((request) => {
            const state = { status: request.status, updatedAt: request.updatedAt, createdAt: request.createdAt, expectedDeliveryAt: request.expectedDeliveryAt };
            const prior = previous.get(request.id);
            if (notificationsReadyRef.current && !prior) {
                freshNotifications.push({ id: `created-${request.id}-${request.createdAt}`, title: "Laundry request placed", body: `${request.batchTag} is now in your laundry queue.`, createdAt: request.createdAt });
            } else if (notificationsReadyRef.current && prior && prior.status !== request.status) {
                freshNotifications.push({ id: `status-${request.id}-${request.updatedAt}`, title: `${request.batchTag} updated`, body: `Your batch is now ${stageLabels[request.status]}.`, createdAt: request.updatedAt });
            }
            if (notificationsReadyRef.current && prior && prior.expectedDeliveryAt !== request.expectedDeliveryAt && request.expectedDeliveryAt) {
                freshNotifications.push({ id: `delivery-${request.id}-${request.updatedAt}`, title: `${request.batchTag} delivery updated`, body: `Expected delivery is now ${dateLabel(request.expectedDeliveryAt, true)}.`, createdAt: request.updatedAt });
            }
            next.set(request.id, state);
        });
        requestStateRef.current = next;
        if (freshNotifications.length) setNotifications((current) => [...freshNotifications.reverse(), ...current].slice(0, 20));
        notificationsReadyRef.current = true;
    }, [requests, user]);
    const disputes = useMemo(() => requests.flatMap((request) => request.disputes.map((dispute) => ({ ...dispute, request }))), [requests]);
    const isStaff = user?.role === "STAFF";
    const loginMutation = useMutation({
        mutationFn: (details) => api("/api/auth/login", { method: "POST", body: JSON.stringify(details) }),
        onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["session"] }); setNotice("Welcome back. You’re signed in."); },
    });
    const logout = async () => { await api("/api/auth/logout", { method: "POST" }); queryClient.removeQueries({ queryKey: ["requests"] }); setNotifications([]); setNotificationOpen(false); setMobileNav(false); await session.refetch(); setTab("overview"); };
    const updateRequest = useMutation({
        mutationFn: ({ id, ...changes }) => api(`/api/requests/${id}`, { method: "PATCH", body: JSON.stringify(changes) }),
        onSuccess: (updated) => {
            queryClient.invalidateQueries({ queryKey: ["requests"] });
            if (detailRequest?.id === updated.id)
                setDetailRequest(updated);
        },
    });
    const deleteRequest = useMutation({
        mutationFn: (id) => api(`/api/requests/${id}`, { method: "DELETE" }),
        onSuccess: () => {
            setDetailRequest(null);
            queryClient.invalidateQueries({ queryKey: ["requests"] });
            setNotice("Your laundry request was deleted.");
        },
        onError: (error) => setNotice(error.message),
    });
    const updateDispute = useMutation({
        mutationFn: ({ id, status, resolution }) => api(`/api/disputes/${id}`, { method: "PATCH", body: JSON.stringify({ status, resolution }) }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["requests"] }),
    });
    const activeRequests = requests.filter((request) => request.status !== "DELIVERED");
    const readyCount = requests.filter((request) => request.status === "READY").length;
    const openDisputes = disputes.filter(({ status }) => status !== "RESOLVED").length;
    const latestRequest = isStaff ? (activeRequests.find((request) => request.status !== "REQUESTED") ?? requests.find((request) => request.status !== "REQUESTED")) : (activeRequests[0] ?? requests[0]);
    const titleMap = {
        overview: isStaff ? "Operations overview" : "Your laundry, sorted",
        laundry: isStaff ? "All laundry" : "My laundry",
        help: "Reports & resolutions",
        operations: "Laundry operations",
        disputes: "Dispute desk",
        "student-records": "Student records",
        notifications: "Notifications",
        profile: "Profile settings",
    };
    const unreadNotifications = notifications.filter((notification) => !notification.read).length;
    useEffect(() => {
        const button = document.querySelector(".notification-button");
        if (!button) return undefined;
        const toggle = () => setNotificationOpen((open) => !open);
        button.addEventListener("click", toggle);
        button.setAttribute("aria-haspopup", "dialog");
        button.setAttribute("aria-expanded", String(notificationOpen));
        return () => button.removeEventListener("click", toggle);
    }, [notificationOpen, user]);
    const currentDate = new Intl.DateTimeFormat("en-IN", { weekday: "long", month: "long", day: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date()).toUpperCase();
    if (session.isLoading)
        return <div className="boot-screen"><div className="brand-mark"><Droplets size={21}/></div><span>Getting your laundry desk ready…</span></div>;
    if (session.error && !Landing)
        return <div className="boot-screen"><div className="load-error"><CircleHelp size={22}/><strong>We couldn’t reach Washday.</strong><span>Check the app server and reload this page.</span><button className="button button-primary" onClick={() => session.refetch()}>Try again</button></div></div>;
    if (!user)
        return showLanding && Landing
            ? <Landing theme={theme} onThemeToggle={() => setTheme((currentTheme) => currentTheme === "night" ? "day" : "night")} onGetStarted={openLogin} onLogin={openLogin} />
            : <LoginScreen onBack={returnToLanding} onSuccess={() => queryClient.invalidateQueries({ queryKey: ["session"] })}/>;
    const navItems = isStaff
        ? [{ id: "overview", label: "Overview", icon: LayoutDashboard }, { id: "operations", label: "Laundry operations", icon: WashingMachine }, { id: "student-records", label: "Student records", icon: Search }, { id: "disputes", label: "Dispute desk", icon: FileWarning, count: openDisputes }, { id: "notifications", label: "Notifications", icon: Bell, count: unreadNotifications }, { id: "profile", label: "Profile settings", icon: Settings }]
        : [{ id: "overview", label: "Overview", icon: LayoutDashboard }, { id: "laundry", label: "My laundry", icon: Shirt }, { id: "help", label: "Reports & help", icon: CircleHelp, count: openDisputes }, { id: "notifications", label: "Notifications", icon: Bell, count: unreadNotifications }, { id: "profile", label: "Profile settings", icon: Settings }];
    return <div className={`app-shell ${theme === "night" ? "app-theme-night" : ""}`}>

    <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>

      <a className="brand" href="#overview" onClick={(event) => { event.preventDefault(); setTab("overview"); }}><span className="brand-mark"><Droplets size={21} strokeWidth={2.6}/></span><span>washday<span className="brand-dot">.</span></span></a>

      <div className="sidebar-section-label">WORKSPACE</div>

      <nav className="side-nav" aria-label="Main navigation">{navItems.map(({ id, label, icon: Icon, count }) => <button key={id} className={`nav-item ${tab === id ? "nav-active" : ""}`} onClick={() => { setTab(id); setMobileNav(false); }}><Icon size={18}/><span>{label}</span>{count ? <span className="nav-count">{count}</span> : null}</button>)}</nav>

      <div className="sidebar-bottom">

        <div className="service-note"><span className="service-note-icon"><ShieldCheck size={15}/></span><div><strong>Every bag gets a tag</strong><p>Track it from pickup to handover.</p></div></div>

        <div className="profile-row"><div className="avatar">{user.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</div><div className="profile-text"><strong>{user.name}</strong><span>{isStaff ? "Laundry team" : `${user.studentId} · Room ${user.room}`}</span></div><button className="icon-button profile-logout" title="Sign out" aria-label="Sign out" onClick={logout}><LogOut size={16}/></button></div>

      </div>

    </aside>

    <main className="main-shell">

      <header className="topbar"><button className="mobile-menu icon-button" aria-label="Open navigation" onClick={() => setMobileNav(!mobileNav)}><Menu size={20}/></button><div className="breadcrumb"><span>{user.hostel || "Maple House"}</span><ChevronRight size={14}/><strong>{titleMap[tab]}</strong></div><div className="topbar-actions"><span className="today-label">{currentDate}</span><button type="button" className="dashboard-theme-toggle" aria-label={`Switch to ${theme === "night" ? "day" : "night"} mode`} aria-pressed={theme === "night"} onClick={() => setTheme((currentTheme) => currentTheme === "night" ? "day" : "night")}><span>{theme === "night" ? <Sun size={15}/> : <Moon size={15}/>}</span><small>{theme === "night" ? "Day" : "Night"}</small></button><button className="icon-button notification-button" title="Notifications"><Bell size={18}/><i /></button><div className="top-avatar">{user.name.charAt(0)}</div></div></header>

      {notice && <div className="toast-note"><CheckCircle2 size={16}/>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={14}/></button></div>}

      <div className="page-content">

        {notificationOpen && <NotificationPopover notifications={notifications} onMarkAllRead={() => setNotifications((current) => current.map((notification) => ({ ...notification, read: true })))} onClose={() => setNotificationOpen(false)}/>} 

        <div className="page-heading"><div><div className="eyebrow">{isStaff ? "LAUNDRY DESK · MAPLE HOUSE" : `GOOD MORNING, ${user.name.split(" ")[0].toUpperCase()}`}</div><h1>{titleMap[tab]}</h1><p>{isStaff ? "A clear view of every bag moving through the laundry room." : "A fresh start, and a clearer view of laundry day."}</p></div>

          {!isStaff && <button className="button button-primary create-button" onClick={() => setModal("request")}><Plus size={17}/>New laundry request</button>}

          {isStaff && tab === "overview" && <button className="button button-secondary" onClick={() => setTab("operations")}><ClipboardList size={16}/>Open laundry queue</button>}

        </div>

        {requestsQuery.isLoading && !["profile", "notifications", "student-records"].includes(tab) ? <div className="content-loading"><span className="spinner"/>Loading laundry records…</div> : requestsQuery.error && !["profile", "notifications", "student-records"].includes(tab) ? <div className="inline-error"><CircleHelp size={17}/>{requestsQuery.error.message}<button onClick={() => requestsQuery.refetch()}>Retry</button></div> : <>

          {tab === "overview" && <Overview user={user} requests={requests} disputes={disputes} activeRequests={activeRequests} readyCount={readyCount} openDisputes={openDisputes} latestRequest={latestRequest} isStaff={!!isStaff} onTab={setTab} onModal={setModal} onAdvance={(request) => {
                    const index = stages.indexOf(request.status);
                    if (index < stages.length - 1)
                        updateRequest.mutate({ id: request.id, status: stages[index + 1] });
                }} busy={updateRequest.isPending}/>}

          {tab === "operations" && isStaff && <StaffQrScanner onCollected={(request, duplicate) => { setDetailRequest(request); queryClient.invalidateQueries({ queryKey: ["requests"] }); setNotice(duplicate ? "This batch was already collected; showing the verified request." : `${request.batchTag} verified and marked collected.`); }} />}

          {(tab === "laundry" || tab === "operations") && <LaundryList requests={requests} isStaff={!!isStaff} onSelect={setDetailRequest} onAdvance={(request) => {
                    const index = stages.indexOf(request.status);
                    if (index < stages.length - 1)
                        updateRequest.mutate({ id: request.id, status: stages[index + 1] });
                }} busy={updateRequest.isPending}/>}

          {(tab === "help" || tab === "disputes") && <DisputeDesk disputes={disputes} isStaff={!!isStaff} onModal={() => setModal("dispute")} onUpdate={(id, status, resolution) => updateDispute.mutate({ id, status, resolution })} busy={updateDispute.isPending}/>}

          {tab === "notifications" && <NotificationsPage notifications={notifications} onMarkAllRead={() => setNotifications((current) => current.map((notification) => ({ ...notification, read: true })))} />}

          {tab === "student-records" && isStaff && <StudentRecords />}

          {tab === "profile" && <ProfileSettings user={user} isStaff={!!isStaff} />}

          <footer className="page-footer"><span>Made for Maple House</span><span><span className="footer-dot"/>Your laundry stays in view.</span></footer>

        </>}

      </div>

    </main>

    {mobileNav && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)}/>}

    {modal === "request" && <RequestModalWithPhotos user={user} onClose={() => setModal(null)} onCreated={(_created, photoError) => { setModal(null); setTab("overview"); queryClient.invalidateQueries({ queryKey: ["requests"] }); setNotice(photoError ? `Your request was created, but ${photoError}` : "Your request is in. Its batch tag and QR code are ready."); }}/>} 

    {modal === "dispute" && <DisputeModal requests={requests} onClose={() => setModal(null)} onCreated={() => { setModal(null); queryClient.invalidateQueries({ queryKey: ["requests"] }); setNotice("Your report is with the laundry team now."); }}/>}

    {detailRequest && <RequestDetailsModal request={detailRequest} onClose={() => setDetailRequest(null)} isStaff={!!isStaff} onSaveDelivery={(expectedDeliveryAt) => updateRequest.mutate({ id: detailRequest.id, expectedDeliveryAt })} onSaveWeight={(recordedWeightKg) => updateRequest.mutate({ id: detailRequest.id, recordedWeightKg })} onPhotosUpdated={(photos) => { setDetailRequest((current) => current ? { ...current, photos } : current); queryClient.invalidateQueries({ queryKey: ["requests"] }); }} canDelete={!isStaff} onDelete={(id) => {
      if (window.confirm("Delete this laundry request? This cannot be undone.")) deleteRequest.mutate(id);
    }} deleteBusy={deleteRequest.isPending}/>} 
    {detailRequest && <BatchPhotoPanel request={detailRequest} canUploadReturn={!!isStaff} onPhotosUpdated={(photos) => { setDetailRequest((current) => current ? { ...current, photos } : current); queryClient.invalidateQueries({ queryKey: ["requests"] }); }} />} 
    {detailRequest && !isStaff && <BatchQrPanel request={detailRequest} />}

  </div>;
}
function LoginScreen({ onSuccess, onBack }) {
    const [mode, setMode] = useState("login");
    const [role, setRole] = useState("STUDENT");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [studentId, setStudentId] = useState("");
    const [hostel, setHostel] = useState("");
    const [room, setRoom] = useState("");
    const [phone, setPhone] = useState("");
    const [password, setPassword] = useState("");
    const [validationError, setValidationError] = useState("");
    const [successMessage, setSuccessMessage] = useState("");
    const loginMutation = useMutation({
        mutationFn: (details) => api("/api/auth/login", {
            method: "POST",
            body: JSON.stringify(details),
        }),
        onSuccess,
    });
    const registerMutation = useMutation({
        mutationFn: (details) => api("/api/auth/register", {
            method: "POST",
            body: JSON.stringify(details),
        }),
        onSuccess: (data) => {
            setEmail(data.user.email);
            setPassword("");
            setMode("login");
            setSuccessMessage("Account created successfully! Please sign in.");
            setValidationError("");
        },
    });
    const login = (event) => {
        event.preventDefault();
        setValidationError("");
        setSuccessMessage("");
        const parsed = loginSchema.safeParse({ email, password });
        if (!parsed.success) {
            setValidationError(parsed.error.issues[0]?.message ?? "Review your login details.");
            return;
        }
        loginMutation.mutate({ ...parsed.data, role });
    };
    const register = (event) => {
        event.preventDefault();
        setValidationError("");
        setSuccessMessage("");
        const parsed = registerSchema.safeParse({
            name,
            email,
            studentId,
            hostel,
            room,
            phone,
            password,
        });
        if (!parsed.success) {
            setValidationError(parsed.error.issues[0]?.message ?? "Review your registration details.");
            return;
        }
        registerMutation.mutate(parsed.data);
    };
    const switchMode = (nextMode) => {
        if (role === "STAFF" && nextMode === "register")
            return;
        setMode(nextMode);
        setValidationError("");
        setSuccessMessage("");
        loginMutation.reset();
        registerMutation.reset();
    };
    return (<main className={`login-screen ${role === "STAFF" ? "login-screen-staff" : "login-screen-student"}`}>

      {onBack && <button type="button" className="login-back-button" onClick={onBack}><ArrowLeft size={16}/>Back to landing</button>}

      <div className="login-card">

        <a className="brand login-brand" href="#">

          <span className="brand-mark">

            <Droplets size={21} strokeWidth={2.6}/>

          </span>

          <span>

            washday<span className="brand-dot">.</span>

          </span>

        </a>

        <div className="login-art">

          <div className="sun-shape"/>

          <div className="laundry-basket">

            <span /><span /><span /><span />

          </div>
          <div className="art-sparkle sparkle-one">✳</div>
          <div className="art-sparkle sparkle-two">✦</div>
          <span className="art-caption">A softer kind of laundry day</span>
        </div>
        <div className="login-copy">
          <div className="eyebrow">WASH SMART · WAIT LESS</div>

          <h1>

            {role === "STAFF"
            ? "Welcome back, laundry team."
            : mode === "login"
                ? "A smoother laundry day starts here."
                : "Ready when your laundry is."}

          </h1>

          <p>
            {role === "STAFF"
            ? "Sign in to manage the queue, update batch stages, and close the loop."
            : mode === "login"
                ? "Sign in to request a collection, follow your batch, and know when it’s ready."
                : "Create your student account and keep every laundry handover in one place."}
          </p>

        </div>
        <div className="login-role-section">
          <span className="login-role-label">CONTINUE AS</span>
          <div className="login-role-options" role="group" aria-label="Choose account type">
            <button type="button" className={`login-role-card ${role === "STUDENT" ? "login-role-active" : ""}`} aria-pressed={role === "STUDENT"} onClick={() => { setRole("STUDENT"); setMode("login"); setValidationError(""); setSuccessMessage(""); loginMutation.reset(); registerMutation.reset(); }}>
              <span className="login-role-icon" aria-hidden="true">S</span>
              <span className="login-role-copy"><strong>Student</strong><small>Register or sign in</small></span>
              <span className="login-role-indicator" aria-hidden="true"/>
            </button>
            <button type="button" className={`login-role-card ${role === "STAFF" ? "login-role-active" : ""}`} aria-pressed={role === "STAFF"} onClick={() => { setRole("STAFF"); setMode("login"); setValidationError(""); setSuccessMessage(""); loginMutation.reset(); registerMutation.reset(); }}>
              <span className="login-role-icon" aria-hidden="true">W</span>
              <span className="login-role-copy"><strong>Staff</strong><small>Staff account sign in</small></span>
              <span className="login-role-indicator" aria-hidden="true"/>
            </button>
          </div>
        </div>

        {role === "STUDENT" && (<div className="auth-switch">

            <button type="button" className={mode === "login" ? "auth-active" : ""} onClick={() => switchMode("login")}>

              Sign in

            </button>

            <button type="button" className={mode === "register" ? "auth-active" : ""} onClick={() => switchMode("register")}>

              Register

            </button>

          </div>)}

        <form className="login-form" onSubmit={mode === "login" ? login : register}>

          {mode === "register" && (<>

              <label>

                Full name

                <input type="text" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} autoComplete="name" placeholder="Enter your full name"/>

              </label>

              <label>

                Student ID

                <input type="text" value={studentId} onChange={(e) => setStudentId(e.target.value)} required placeholder="Enter your student ID"/>

              </label>

              <label>
                Hostel name
                <input type="text" value={hostel} onChange={(e) => setHostel(e.target.value)} required placeholder="Enter your hostel"/>
              </label>
              <label>
                Room number
                <input type="text" value={room} onChange={(e) => setRoom(e.target.value)} required placeholder="Enter your room number"/>
              </label>
             <label>
                Phone number
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required placeholder="Enter your phone number"/>
              </label>
            </>)}
          <label>
            Email address
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="Enter your email"/>
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === "register" ? 8 : 1} maxLength={72} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "register"
            ? "Create a password (8+ characters)"
            : "Enter your password"}/>
          </label>

          {successMessage && (<div className="form-success">{successMessage}</div>)}

          {(validationError ||
            loginMutation.error ||
            registerMutation.error) && (<div className="form-error">
                <CircleHelp size={15}/>
                {validationError ||
                loginMutation.error?.message ||
                registerMutation.error?.message}

              </div>)}
          <button className="button button-primary login-submit" disabled={loginMutation.isPending || registerMutation.isPending}>
            {loginMutation.isPending || registerMutation.isPending ? (<span className="spinner spinner-light"/>) : mode === "login" ? (<>Sign in <ArrowRight size={16}/></>) : (<>Create account <ArrowRight size={16}/></>)}
          </button>
        </form>
        <div className="login-foot">
          <span>
            <ShieldCheck size={14}/>
            Private student & staff workspaces
          </span>
          <span>© Washday 2026</span>
        </div>

      </div>

    </main>);
}
function NotificationList({ notifications, onMarkAllRead, compact = false }) {
    return <div className={`notification-list ${compact ? "notification-list-compact" : ""}`}>{notifications.length ? notifications.map((notification) => <article className={`notification-item ${notification.read ? "notification-read" : ""}`} key={notification.id}><span className="notification-item-icon"><Bell size={15}/></span><div><strong>{notification.title}</strong><p>{notification.body}</p><small>{dateLabel(notification.createdAt, true)}</small></div></article>) : <div className="notification-empty"><Bell size={20}/><strong>All caught up</strong><span>Request and stage updates will appear here.</span></div>}{notifications.length > 0 && <button type="button" className="text-button notification-mark-read" onClick={onMarkAllRead}>Mark all as read <Check size={13}/></button>}</div>;
}
function BatchQrCard({ request, compact = false }) {
    const [qrSrc, setQrSrc] = useState("");
    useEffect(() => {
        let active = true;
        if (!request?.qrPayload) {
            setQrSrc("");
            return () => { active = false; };
        }
        QRCode.toDataURL(request.qrPayload, { width: compact ? 168 : 220, margin: 1, errorCorrectionLevel: "M" })
            .then((value) => { if (active) setQrSrc(value); })
            .catch(() => { if (active) setQrSrc(""); });
        return () => { active = false; };
    }, [request?.qrPayload, compact]);
    if (!request?.qrPayload)
        return null;
    return <section className={`batch-qr-card ${compact ? "batch-qr-card-compact" : ""}`}><div className="batch-qr-copy"><div className="panel-kicker">BATCH COLLECTION QR</div><h3>Scan to collect {request.batchTag}</h3><p>Staff scan this verified code to open the request and move it from Placed to Collected.</p></div>{qrSrc ? <img className="batch-qr-image" src={qrSrc} alt={`Collection QR code for ${request.batchTag}`}/> : <span className="spinner"/>}<div className="batch-qr-meta"><span>{request.studentId}</span><span>{quantityLabel(request)} clothes</span><span>{dateLabel(request.dropOffAt, true)}</span></div>{qrSrc && <a className="text-button" href={qrSrc} download={`${request.batchTag}-collection-qr.png`}>Download QR</a>}</section>;
}
function BatchQrPanel({ request }) {
    return <aside className="batch-qr-float"><BatchQrCard request={request}/></aside>;
}
function StaffQrScanner({ onCollected }) {
    const [scannerOpen, setScannerOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const scannerRef = useRef(null);
    const processingRef = useRef(false);
    useEffect(() => {
        if (!scannerOpen)
            return undefined;
        let cancelled = false;
        const scanner = new Html5Qrcode("staff-qr-reader");
        scannerRef.current = scanner;
        const stopScanner = async () => {
            try { await scanner.stop(); } catch { /* scanner may already be stopped */ }
            try { scanner.clear(); } catch { /* no-op */ }
        };
        scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 250, height: 250 } }, async (decodedText) => {
            if (cancelled || processingRef.current)
                return;
            processingRef.current = true;
            setBusy(true);
            setError("");
            await stopScanner();
            setScannerOpen(false);
            try {
                const result = await api("/api/requests/scan", { method: "POST", body: JSON.stringify({ qrPayload: decodedText }) });
                onCollected(result.request, false);
            } catch (scanError) {
                if (scanError.status === 409 && scanError.data?.request)
                    onCollected(scanError.data.request, true);
                setError(scanError.message);
            } finally {
                processingRef.current = false;
                setBusy(false);
            }
        }, () => undefined).catch(() => {
            if (!cancelled) {
                setError("Camera access was unavailable. Check browser permissions and try again.");
                setScannerOpen(false);
            }
        });
        return () => {
            cancelled = true;
            scanner.stop().catch(() => undefined);
            scannerRef.current = null;
        };
    }, [scannerOpen, onCollected]);
    const closeScanner = () => {
        scannerRef.current?.stop().catch(() => undefined);
        setScannerOpen(false);
    };
    return <section className="panel qr-scanner-panel"><div className="qr-scanner-head"><div><div className="panel-kicker">STAFF COLLECTION CHECK-IN</div><h2>Scan a batch QR</h2><p>Scan the student’s code to verify the request and mark it Collected.</p></div><Badge tone="neutral">Staff only</Badge></div>{scannerOpen ? <><div id="staff-qr-reader" className="qr-reader"/><button type="button" className="button button-secondary" onClick={closeScanner}>Stop scanner</button></> : <button type="button" className="button button-primary" onClick={() => { setError(""); setScannerOpen(true); }}>Open camera scanner</button>}{busy && <div className="qr-scanner-status"><span className="spinner"/>Verifying batch…</div>}{error && <div className="form-error"><CircleHelp size={14}/>{error}</div>}</section>;
}
function DemoPhotoGallery({ photos = [], batchTag, compact = false }) {
    if (!photos.length)
        return null;
    return <section className={`demo-photo-section ${compact ? "demo-photo-section-compact" : ""}`}><div className="demo-photo-heading"><div><div className="panel-kicker">DEMO EVIDENCE · {batchTag}</div><h3>Batch photo record</h3></div><Badge tone="neutral">Demo photos</Badge></div><div className="demo-photo-grid">{photos.map((photo) => <figure className="demo-photo-card" key={photo.id}><div className="demo-photo-frame"><img src={photo.url} alt={photo.label} loading="lazy" referrerPolicy="no-referrer"/><span>DEMO</span></div><figcaption><strong>{photo.label}</strong><small>{photo.studentId} · {batchTag}</small></figcaption></figure>)}</div></section>;
}
function BatchPhotoPanel({ request, canUploadReturn = false, onPhotosUpdated }) {
    const [files, setFiles] = useState([]);
    const uploadMutation = useMutation({
        mutationFn: () => uploadLaundryPhotos(request.id, files, "STAFF_RETURN"),
        onSuccess: (result) => {
            onPhotosUpdated?.([...(request.photos || []), ...result.photos]);
            setFiles([]);
        },
    });
    const canCapture = canUploadReturn && ["READY", "DELIVERED"].includes(request?.status);
    if (!request?.photos?.length && !canCapture)
        return null;
    return <aside className="batch-photo-float"><DemoPhotoGallery photos={request.photos} batchTag={request.batchTag}/>{canCapture && <PhotoCapture files={files} setFiles={setFiles} title="Capture return photos" hint="Take photos of the cleaned and folded clothes before handing the batch back." onConfirm={() => uploadMutation.mutate()} busy={uploadMutation.isPending}/>} {uploadMutation.error && <div className="form-error photo-upload-error"><CircleHelp size={14}/>{uploadMutation.error.message}</div>}</aside>;
}
function StudentRecords() {
    const [search, setSearch] = useState("");
    const [studentId, setStudentId] = useState("");
    const [filter, setFilter] = useState("ALL");
    const recordsQuery = useQuery({
        queryKey: ["student-records", studentId, filter],
        queryFn: () => api(`/api/students/${encodeURIComponent(studentId)}?filter=${filter}`),
        enabled: !!studentId,
        retry: false,
    });
    const submit = (event) => {
        event.preventDefault();
        const normalized = search.trim().toUpperCase();
        if (normalized)
            setStudentId(normalized);
    };
    const student = recordsQuery.data?.student;
    const requests = recordsQuery.data?.requests ?? [];
    const disputeCount = requests.reduce((total, request) => total + request.disputes.length, 0);
    return <section className="student-records-layout"><div className="panel student-records-search"><div><div className="panel-kicker">STAFF ONLY · SECURE LOOKUP</div><h2>Find a student record</h2><p>Search by the student’s unique ID to view their complete laundry history.</p></div><form className="student-search-form" onSubmit={submit}><label className="search-box"><Search size={15}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Enter Student ID" aria-label="Student ID"/></label><button className="button button-primary" disabled={!search.trim()}>Search records</button></form></div>{recordsQuery.isLoading && <div className="content-loading"><span className="spinner"/>Loading student records…</div>}{recordsQuery.error && <div className="inline-error"><CircleHelp size={17}/>{recordsQuery.error.message}<button onClick={() => recordsQuery.refetch()}>Retry</button></div>}{student && !recordsQuery.isLoading && <><div className="panel student-profile-card"><div className="profile-large-avatar">{student.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</div><div className="student-profile-copy"><div className="panel-kicker">STUDENT PROFILE</div><h2>{student.name}</h2><span>{student.studentId} · {student.hostel} · Room {student.room}</span><span>{student.email} · {student.phone || "No phone on file"}</span></div><div className="student-profile-stats"><strong>{requests.length}</strong><span>Requests shown</span><strong>{disputeCount}</strong><span>Disputes</span></div></div><div className="student-records-toolbar"><div><div className="panel-kicker">REQUEST HISTORY</div><h2>{student.name}’s laundry records</h2></div><div className="student-record-filter" role="group" aria-label="Filter student requests">{[["ALL", "All"], ["ACTIVE", "Active"], ["COMPLETED", "Completed"], ["DISPUTED", "Disputed"]].map(([value, label]) => <button type="button" key={value} className={filter === value ? "filter-active" : ""} onClick={() => setFilter(value)}>{label}</button>)}</div></div>{requests.length ? <div className="student-request-history">{requests.map((request) => <article className="panel student-record-card" key={request.id}><div className="student-record-head"><div><div className="panel-kicker">BATCH {request.batchTag}</div><h3>{quantityLabel(request)} items · {dateLabel(request.createdAt)}</h3></div><Badge tone={statusTone(request.status)}>{stageLabels[request.status]}</Badge></div><div className="student-record-facts"><div><span>Collection</span><strong>{dateLabel(request.pickupAt, true)}</strong></div><div><span>Collected</span><strong>{request.collectedAt ? dateLabel(request.collectedAt, true) : "Not recorded"}</strong></div><div><span>Expected delivery</span><strong>{dateLabel(request.expectedDeliveryAt || request.expectedAt, true)}</strong></div><div><span>Weight</span><strong>{request.recordedWeightKg ? `${request.recordedWeightKg} kg` : "Not recorded"}</strong></div></div><div className="student-record-items"><span>Items</span><strong>{itemList(request.items).map((item) => `${item.name} × ${item.quantity}`).join(", ")}</strong></div>{request.deliveryUpdates?.length > 0 && <div className="student-audit-list"><span>Delivery date audit</span>{request.deliveryUpdates.map((update) => <div key={update.id}><strong>{dateLabel(update.expectedDeliveryAt, true)}</strong><small>{dateLabel(update.changedAt, true)} · {update.staff?.name || "Staff"}</small></div>)}</div>}{request.disputes.length > 0 && <div className="student-dispute-list"><span>Disputes & resolutions</span>{request.disputes.map((dispute) => <div key={dispute.id}><strong>{dispute.issueType} · {dispute.itemName} <Badge tone={statusTone(dispute.status)}>{dispute.status.toLowerCase()}</Badge></strong><p>{dispute.description}</p>{dispute.resolution && <small>Resolution: {dispute.resolution}</small>}</div>)}</div>}</article>)}</div> : <div className="panel empty-table"><span className="empty-illustration"><Search size={22}/></span><strong>No requests match this filter</strong><span>Try another student record filter.</span></div>}</>}{!student && !recordsQuery.isLoading && !recordsQuery.error && <div className="panel student-records-empty"><span className="empty-illustration"><Search size={22}/></span><strong>Search a student to begin</strong><span>Student records, batch history, delivery updates, weights, and dispute resolutions will appear here.</span></div>}</section>;
}
function NotificationPopover({ notifications, onMarkAllRead, onClose }) {
    return <aside className="notification-popover" role="dialog" aria-label="Notifications"><div className="notification-popover-head"><div><div className="panel-kicker">LIVE UPDATES</div><h2>Notifications</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close notifications"><X size={16}/></button></div><NotificationList notifications={notifications.slice(0, 6)} onMarkAllRead={onMarkAllRead} compact /></aside>;
}
function NotificationsPage({ notifications, onMarkAllRead }) {
    return <section className="notifications-page"><div className="panel notifications-intro"><span className="notifications-intro-icon"><Bell size={22}/></span><div><div className="panel-kicker">KEEP YOUR PLACE</div><h2>Updates that follow your laundry</h2><p>See when a request is placed and when the laundry team moves it to a new stage.</p></div><button type="button" className="button button-secondary" onClick={onMarkAllRead}>Mark all as read</button></div><div className="panel notifications-panel"><div className="panel-header"><div><div className="panel-kicker">YOUR ACTIVITY</div><h2>Recent notifications</h2></div><Badge tone="green">Live</Badge></div><NotificationList notifications={notifications} onMarkAllRead={onMarkAllRead}/></div></section>;
}
function ProfileSettings({ user, isStaff }) {
    const details = [
        ["Full name", user.name],
        ["Email address", user.email],
        ["Phone number", user.phone || "Not added"],
        ["Hostel", user.hostel || "Not added"],
        ["Room", user.room || "Not added"],
        ["Student ID", user.studentId || "Staff account"],
        ["Account role", user.role === "STAFF" ? "Laundry staff" : "Student"],
        ["Account ID", user.id],
    ];
    return <section className="profile-settings"><div className="profile-hero-card"><div className="profile-large-avatar">{user.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</div><div><div className="panel-kicker">ACCOUNT PROFILE</div><h2>{user.name}</h2><p>{isStaff ? "Laundry staff workspace" : "Student laundry workspace"}</p></div><Badge tone="green">{user.role === "STAFF" ? "Staff" : "Student"}</Badge></div><div className="profile-details-grid">{details.map(([label, value]) => <div className="profile-detail-card" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div><div className="panel profile-security"><div className="profile-security-icon"><ShieldCheck size={19}/></div><div><strong>Account access</strong><p>Your role and permissions are managed securely by Washday. Contact the laundry desk if any profile detail needs correcting.</p></div><Settings size={18}/></div></section>;
}
function Overview({ user, requests, disputes, activeRequests, readyCount, openDisputes, latestRequest, isStaff, onTab, onModal, onAdvance, busy }) {
    const inProgress = requests.filter((request) => !["DELIVERED", "READY"].includes(request.status)).length;
    const metrics = isStaff ? [
        { label: "Bags in progress", number: inProgress, note: "Across all hostels", icon: WashingMachine, tone: "metric-blue", change: "Live queue" },
        { label: "Ready for handover", number: readyCount, note: "Waiting at the desk", icon: PackageCheck, tone: "metric-green", change: "Needs pickup" },
        { label: "Open reports", number: openDisputes, note: "Awaiting a resolution", icon: FileWarning, tone: "metric-amber", change: "View reports" },
    ] : [
        { label: "In the laundry", number: activeRequests.filter((request) => !["READY"].includes(request.status)).length, note: "Moving through the wash", icon: WashingMachine, tone: "metric-blue", change: "On the way" },
        { label: "Ready to collect", number: readyCount, note: "At the laundry desk", icon: PackageCheck, tone: "metric-green", change: "Pick it up" },
        { label: "Reports in progress", number: openDisputes, note: "Your issue has a trail", icon: FileWarning, tone: "metric-amber", change: "See updates" },
    ];
    const latestDispute = disputes[0];
    return <>

    <section className="metrics-grid">{metrics.map(({ label, number, note, icon: Icon, tone, change }, index) => <button key={label} className={`metric-card ${tone}`} onClick={() => onTab(isStaff ? index === 2 ? "disputes" : "operations" : index === 2 ? "help" : "laundry")}><div className="metric-top"><span>{label}</span><Icon size={18}/></div><div className="metric-value">{number}<span className="metric-note">{note}</span></div><div className="metric-bottom"><span className="metric-sparkline">{index === 0 ? "⌁⌁⌁⌁⌁" : index === 1 ? "⌁⌁⌁" : "⌁⌁⌁⌁"}</span><span>{change}<ArrowUpRight size={13}/></span></div></button>)}</section>

    <section className="home-grid">

      <div className="panel current-panel"><div className="panel-header"><div><div className="panel-kicker">{isStaff ? "NEXT UP IN THE QUEUE" : "YOUR LATEST BAG"}</div><h2>{latestRequest ? `${latestRequest.batchTag} is ${latestRequest.status === "READY" ? "ready" : latestRequest.status === "DELIVERED" ? "back with you" : "on the move"}` : "Your laundry journey starts here"}</h2></div>{latestRequest && <Badge tone={statusTone(latestRequest.status)}>{stageLabels[latestRequest.status]}</Badge>}</div>

        {latestRequest ? <><div className="request-summary"><div className="laundry-glyph"><Shirt size={22}/></div><div className="request-summary-copy"><strong>{latestRequest.studentName} <span>· {latestRequest.room}</span></strong><span>{latestRequest.batchTag} <i /> {quantityLabel(latestRequest)} items <i /> {latestRequest.hostel}</span></div><button className="icon-button arrow-link" aria-label="View laundry details" onClick={() => onTab(isStaff ? "operations" : "laundry")}><ArrowRight size={18}/></button></div><LaundryTimeline status={latestRequest.status} expectedAt={latestRequest.expectedDeliveryAt || latestRequest.expectedAt}/>{!isStaff && <BatchQrCard request={latestRequest} compact/>}<DemoPhotoGallery photos={latestRequest.photos} batchTag={latestRequest.batchTag} compact/>{isStaff && <button className="button button-secondary full-width" disabled={busy || latestRequest.status === "DELIVERED"} onClick={() => onAdvance(latestRequest)}>{latestRequest.status === "DELIVERED" ? "Completed" : `Move to ${stageLabels[stages[stages.indexOf(latestRequest.status) + 1]]}`}<ArrowRight size={15}/></button>}</> : <div className="empty-card"><span className="empty-illustration"><Shirt size={25}/></span><strong>No bags in the wash yet</strong><span>Book a collection and keep track from the first pickup.</span>{!isStaff && <button className="text-button" onClick={() => onModal("request")}>Schedule a collection <ArrowRight size={14}/></button>}</div>}

      </div>
      <div className="panel side-panel"><div className="panel-header"><div><div className="panel-kicker">{isStaff ? "TODAY AT THE DESK" : "THE LITTLE DETAILS"}</div><h2>{isStaff ? "Laundry desk" : "Pickup & drop-off"}</h2></div><span className="panel-soft-icon"><Clock3 size={18}/></span></div>
        <div className="schedule-card"><div className="schedule-date"><span>{latestRequest ? dateLabel(latestRequest.pickupAt).split(" ")[0] : "—"}</span><small>{latestRequest ? dateLabel(latestRequest.pickupAt).split(" ").slice(1).join(" ").toUpperCase() : "NO PICKUP"}</small></div><div className="schedule-info"><strong>{latestRequest ? "Collection window" : "Collection window"}</strong><span>{latestRequest ? dateLabel(latestRequest.pickupAt, true) : "Choose a time that works for you"}</span><Badge tone={latestRequest ? "green" : "neutral"}>{latestRequest ? "Scheduled" : "Not booked"}</Badge></div></div>
        <div className="schedule-row"><span className="schedule-icon"><PackageCheck size={16}/></span><div><strong>{latestRequest ? "Expected delivery" : "Clear return times"}</strong><span>{latestRequest ? dateLabel(latestRequest.expectedDeliveryAt || latestRequest.expectedAt, true) : "See an ETA before clothes leave your hands."}</span></div><span className="schedule-arrow"><ArrowRight size={15}/></span></div>
        <div className="assurance"><div className="assurance-check"><Check size={14}/></div><span><strong>A tag stays with your bag</strong>Each batch has its own tracking ID.</span></div>
        {!isStaff && <button className="button button-primary full-width schedule-cta" onClick={() => onModal("request")}><Plus size={16}/>Plan a collection</button>}

      </div>

    </section>

    <section className="lower-grid"><div className="panel history-panel"><div className="panel-header"><div><div className="panel-kicker">{isStaff ? "THE LATEST MOVEMENT" : "A LITTLE HISTORY"}</div><h2>{isStaff ? "Recently updated" : "Recent laundry"}</h2></div><button className="text-button" onClick={() => onTab(isStaff ? "operations" : "laundry")}>See all <ArrowRight size={14}/></button></div>

      {requests.length ? <div className="compact-list">{requests.slice(0, 3).map((request) => <div className="compact-row" key={request.id}><span className="compact-icon"><Shirt size={17}/></span><div className="compact-info"><strong>{request.batchTag}<span> · {quantityLabel(request)} items</span></strong><span>{isStaff ? `${request.studentName} · Room ${request.room}` : `${dateLabel(request.createdAt)} · ${request.hostel}`}</span></div><Badge tone={statusTone(request.status)}>{stageLabels[request.status]}</Badge></div>)}</div> : <div className="quiet-empty">Your past collections will appear here.</div>}

    </div><div className="panel update-panel"><div className="panel-header"><div><div className="panel-kicker">{isStaff ? "NEEDS A HUMAN TOUCH" : "WE’RE HERE IF YOU NEED US"}</div><h2>{isStaff ? "Latest report" : "Reports & resolution"}</h2></div><span className="panel-soft-icon"><CircleHelp size={18}/></span></div>

        {latestDispute ? <div className="latest-report"><div className="report-title"><span className="report-bullet"/>{latestDispute.issueType}<Badge tone={statusTone(latestDispute.status)}>{latestDispute.status.toLowerCase()}</Badge></div><p>{latestDispute.itemName} · {latestDispute.request.batchTag}</p><span className="report-date">Opened {dateLabel(latestDispute.createdAt)}</span><button className="text-button" onClick={() => onTab(isStaff ? "disputes" : "help")}>View investigation <ArrowRight size={14}/></button></div> : <div className="no-reports"><span className="no-report-check"><CheckCircle2 size={19}/></span><strong>Nothing to report</strong><p>If something’s missing or damaged, tell us here and we’ll follow it through.</p><button className="text-button" onClick={() => onModal("dispute")}>Report an issue <ArrowRight size={14}/></button></div>}

      </div></section>

    <div className="hint-strip"><Sparkles size={15}/><span>{isStaff ? "A clear batch tag helps keep every item with its owner." : "A little more certainty for a day that already has enough surprises."}</span><span className="hint-sticker">WASH · RINSE · RETURN</span></div>

  </>;
}
function LaundryTimeline({ status, expectedAt }) {
    const current = stages.indexOf(status);
    return <div className="timeline-wrap"><div className="timeline-head"><span>PROCESSING JOURNEY</span><span>{status === "DELIVERED" ? "Finished" : `Expected ${dateLabel(expectedAt, true)}`}</span></div><div className="timeline">{stages.map((stage, index) => <div key={stage} className={`timeline-step ${index < current ? "step-done" : ""} ${index === current ? "step-current" : ""}`}><span className="timeline-node">{index < current ? <Check size={11}/> : <i />}</span><span className="timeline-label">{stageLabels[stage]}</span></div>)}</div><div className="timeline-hint"><span className="timeline-hint-dot"/>{stageHints[status]} <span className="timeline-tag">Tagged · in view</span></div></div>;
}
function LaundryList({ requests, isStaff, onSelect, onAdvance, busy }) {
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("ALL");
    const visibleRequests = isStaff ? requests.filter((request) => request.status !== "REQUESTED") : requests;
    const filtered = visibleRequests.filter((request) => {
        const query = search.toLowerCase();
        const matchesSearch = `${request.batchTag} ${request.studentName} ${request.room} ${request.hostel}`.toLowerCase().includes(query);
        return matchesSearch && (filter === "ALL" || request.status === filter);
    });
    return <section className="panel table-panel"><div className="table-toolbar"><div><div className="panel-kicker">{isStaff ? "ALL HOSTELS · EVERY ACTIVE BATCH" : "YOUR COLLECTIONS · EVERY ITEM ACCOUNTED FOR"}</div><h2>{isStaff ? "Batch tracker" : "Laundry requests"}</h2></div><div className="table-controls"><label className="search-box"><Search size={15}/><input placeholder={isStaff ? "Search batch or student" : "Search your laundry"} value={search} onChange={(event) => setSearch(event.target.value)}/></label><div className="select-wrap"><select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter laundry by status"><option value="ALL">All stages</option>{stages.map((stage) => <option value={stage} key={stage}>{stageLabels[stage]}</option>)}</select><ChevronDown size={14}/></div></div></div>

    {filtered.length ? <div className="request-table-wrap"><table className="request-table"><thead><tr><th>BATCH / STUDENT</th><th>ITEMS</th><th>COLLECTED</th><th>EXPECTED DELIVERY</th><th>STAGE</th><th>{isStaff ? "UPDATE" : ""}</th></tr></thead><tbody>{filtered.map((request) => <tr key={request.id}><td><div className="batch-cell"><span className="table-icon"><Shirt size={16}/></span><div><strong>{request.batchTag}</strong><span>{isStaff ? `${request.studentName} · Room ${request.room}` : request.hostel}</span></div></div></td><td><strong>{quantityLabel(request)} pieces</strong><small>{itemList(request.items).map((item) => item.name).join(", ")}</small></td><td>{dateLabel(request.pickupAt)}</td><td><strong>{dateLabel(request.expectedDeliveryAt || request.expectedAt)}</strong><small>{dateLabel(request.expectedDeliveryAt || request.expectedAt, true).split(", ").slice(-1)}</small></td><td><Badge tone={statusTone(request.status)}>{stageLabels[request.status]}</Badge></td><td>{isStaff ? <div className="staff-row-actions"><button className="icon-button row-open" title="View batch details" aria-label={`View batch ${request.batchTag}`} onClick={() => onSelect(request)}><ChevronRight size={17}/></button>{request.status !== "DELIVERED" ? <button className="advance-button" disabled={busy} onClick={() => onAdvance(request)}>{stages[stages.indexOf(request.status) + 1] === "DELIVERED" ? "Deliver" : "Advance"}<ArrowRight size={13}/></button> : <span className="delivered-mark"><CheckCircle2 size={16}/>Done</span>}</div> : <button className="icon-button row-open" title="View this batch" aria-label={`View batch ${request.batchTag}`} onClick={() => onSelect(request)}><ChevronRight size={17}/></button>}</td></tr>)}</tbody></table></div> : <div className="empty-table"><span className="empty-illustration"><Search size={22}/></span><strong>No laundry found</strong><span>Try another name or stage.</span></div>}

    <div className="table-foot"><span>Showing {filtered.length} of {visibleRequests.length} batches</span><span>{isStaff ? "Scan a placed batch to verify collection, then advance it as it moves through the laundry." : "Batch tags and return times stay attached to each request."}</span></div>

  </section>;
}
function DisputeDesk({ disputes, isStaff, onModal, onUpdate, busy }) {
    const [resolutionText, setResolutionText] = useState({});
    return <section className="dispute-layout"><div className="dispute-main"><div className="panel dispute-panel"><div className="table-toolbar"><div><div className="panel-kicker">{isStaff ? "FOLLOW EACH REPORT THROUGH" : "YOUR CONCERNS HAVE A PAPER TRAIL"}</div><h2>{isStaff ? "Investigation queue" : "Your reports"}</h2></div>{!isStaff && <button className="button button-primary" onClick={onModal}><Plus size={16}/>Report an issue</button>}</div>

    {disputes.length ? <div className="case-list">{disputes.map(({ id, status, issueType, itemName, description, resolution, createdAt, request }) => <article className="case-card" key={id}><div className="case-top"><span className="case-symbol"><FileWarning size={18}/></span><div className="case-title"><strong>{issueType}<span> · {itemName}</span></strong><small>{request.batchTag} <i /> {request.studentName} · Room {request.room}</small></div><Badge tone={statusTone(status)}>{status.toLowerCase()}</Badge></div><p className="case-description">{description}</p>{resolution && <div className="resolution-note"><span><Sparkles size={14}/>Staff update</span><p>{resolution}</p></div>}<div className="case-bottom"><span>Opened {dateLabel(createdAt, true)}</span>{isStaff && status !== "RESOLVED" && <div className="case-actions"><input aria-label="Investigation note" placeholder="Add an update or resolution…" value={resolutionText[id] ?? resolution} onChange={(event) => setResolutionText({ ...resolutionText, [id]: event.target.value })}/><select aria-label="Update report status" value={status} onChange={(event) => onUpdate(id, event.target.value, resolutionText[id] ?? resolution)}><option value="OPEN">Open</option><option value="INVESTIGATING">Investigating</option><option value="RESOLVED">Resolve</option></select><button className="icon-button save-case" disabled={busy} title="Save investigation update" onClick={() => onUpdate(id, status, resolutionText[id] ?? resolution)}><Check size={16}/></button></div>}{isStaff && status === "RESOLVED" && <span className="resolved-label"><CheckCircle2 size={15}/>Resolution recorded</span>}</div></article>)}</div> : <div className="empty-table"><span className="empty-illustration"><CheckCircle2 size={22}/></span><strong>No open laundry reports</strong><span>{isStaff ? "New missing or damaged item reports will appear here." : "If something comes back missing or damaged, report it here."}</span>{!isStaff && <button className="text-button" onClick={onModal}>Start a report <ArrowRight size={14}/></button>}</div>}

  </div></div><aside className="panel resolution-sidebar"><span className="resolution-art"><span /><span /><span /></span><div className="panel-kicker">A FAIR FOLLOW-THROUGH</div><h2>{isStaff ? "Make the next step clear." : "Something not quite right?"}</h2><p>{isStaff ? "Keep updates attached to the report. Students can follow the investigation without chasing the laundry desk." : "Tell us which item and what happened. The laundry team will investigate and leave updates right here."}</p><div className="resolution-steps"><span><i>01</i>{isStaff ? "Check the batch" : "Choose your batch"}</span><span><i>02</i>{isStaff ? "Investigate & update" : "Describe the issue"}</span><span><i>03</i>{isStaff ? "Record a resolution" : "Follow the resolution"}</span></div>{!isStaff && <button className="button button-secondary full-width" onClick={onModal}><FileWarning size={15}/>Start a missing or damage report</button>}</aside></section>;
}
function PhotoCapture({ files, setFiles, title, hint, onConfirm, confirmLabel = "Confirm & upload photos", busy = false }) {
    const videoRef = useRef(null);
    const streamRef = useRef(null);
    const [cameraOpen, setCameraOpen] = useState(false);
    const [cameraError, setCameraError] = useState("");
    const previews = useMemo(() => files.map((file) => ({ file, url: URL.createObjectURL(file) })), [files]);
    useEffect(() => () => previews.forEach(({ url }) => URL.revokeObjectURL(url)), [previews]);
    useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);
    useEffect(() => {
        if (!cameraOpen || !videoRef.current || !streamRef.current)
            return;
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => undefined);
    }, [cameraOpen]);
    const stopCamera = () => {
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setCameraOpen(false);
    };
    const openCamera = async () => {
        setCameraError("");
        if (!navigator.mediaDevices?.getUserMedia) {
            setCameraError("Live camera preview is unavailable here. Use the photo chooser instead.");
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
            streamRef.current = stream;
            setCameraOpen(true);
        } catch {
            setCameraError("Camera permission was not granted. You can still choose photos from your device.");
        }
    };
    const capturePhoto = () => {
        const video = videoRef.current;
        if (!video || files.length >= 6)
            return;
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth || 1280;
        canvas.height = video.videoHeight || 720;
        canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
            if (blob)
                setFiles([...files, new File([blob], `laundry-photo-${Date.now()}.jpg`, { type: "image/jpeg" })]);
        }, "image/jpeg", 0.88);
    };
    const addFiles = (event) => {
        const selected = Array.from(event.target.files || []).filter((file) => file.type.startsWith("image/"));
        setFiles([...files, ...selected].slice(0, 6));
        event.target.value = "";
    };
    const removeFile = (index) => setFiles(files.filter((_, fileIndex) => fileIndex !== index));
    return <fieldset className="photo-capture"><div className="photo-capture-heading"><div><div className="panel-kicker">PHOTO EVIDENCE</div><h3>{title}</h3><p>{hint}</p></div><Badge tone="neutral">{files.length}/6</Badge></div>{cameraOpen && <div className="camera-preview"><video ref={videoRef} playsInline muted/><div><button type="button" className="button button-primary" onClick={capturePhoto} disabled={files.length >= 6}><Camera size={14}/>Capture photo</button><button type="button" className="button button-secondary" onClick={stopCamera}>Close camera</button></div></div>}<div className="photo-capture-actions"><button type="button" className="button button-secondary" onClick={cameraOpen ? stopCamera : openCamera}><Camera size={14}/>{cameraOpen ? "Close camera" : "Open camera"}</button><label className="button button-secondary photo-chooser"><ImagePlus size={14}/>Choose photos<input type="file" accept="image/*" capture="environment" multiple onChange={addFiles}/></label></div>{cameraError && <small className="photo-capture-error">{cameraError}</small>}{previews.length > 0 && <div className="photo-preview-grid">{previews.map(({ file, url }, index) => <div className="photo-preview" key={`${file.name}-${index}`}><img src={url} alt={`Selected laundry photo ${index + 1}`}/><button type="button" className="icon-button" aria-label={`Remove photo ${index + 1}`} onClick={() => removeFile(index)}><X size={14}/></button></div>)}</div>}{files.length > 0 && <div className="photo-capture-confirm"><CheckCircle2 size={14}/><span>{files.length} photo{files.length === 1 ? "" : "s"} ready. Review them before confirming.</span>{onConfirm && <button type="button" className="button button-primary" disabled={busy} onClick={onConfirm}>{busy ? <span className="spinner spinner-light"/> : confirmLabel}</button>}</div>}</fieldset>;
}
function RequestDetailsModal({ request, onClose, isStaff = false, onSaveDelivery, onSaveWeight, canDelete = false, onDelete, deleteBusy = false }) {
    const items = itemList(request.items);
    const [deliveryValue, setDeliveryValue] = useState(localDateTimeValue(request.expectedDeliveryAt));
    const [weightValue, setWeightValue] = useState(request.recordedWeightKg ?? "");
    const collectionTime = request.collectedAt || (request.status !== "REQUESTED" ? request.updatedAt : null);
    const minDelivery = localDateTimeValue(collectionTime);
    const maxDelivery = collectionTime ? localDateTimeValue(new Date(new Date(collectionTime).getTime() + 7 * 24 * 60 * 60 * 1000)) : "";
    const saveDelivery = () => {
        if (deliveryValue)
            onSaveDelivery?.(new Date(deliveryValue).toISOString());
    };
    const saveWeight = () => {
        if (weightValue !== "")
            onSaveWeight?.(Number(weightValue));
    };
    return <Modal title={request.batchTag} eyebrow="BATCH DETAILS · TRACKING" onClose={onClose}><div className="details-content"><div className="details-status"><div><Badge tone={statusTone(request.status)}>{stageLabels[request.status]}</Badge><p>{stageHints[request.status]}</p></div><div className="details-tag"><PackageCheck size={19}/><span>Tagged batch</span></div></div><LaundryTimeline status={request.status} expectedAt={request.expectedDeliveryAt || request.expectedAt}/><div className="details-section"><div className="panel-kicker">ITEMS IN THIS BATCH · {quantityLabel(request)} TOTAL</div>{items.map((item, index) => <div className="detail-item" key={`${item.name}-${index}`}><span className="detail-item-icon"><Shirt size={15}/></span><strong>{item.name}</strong><span>× {item.quantity}</span></div>)}</div><div className="details-grid"><div><span>Collection window</span><strong>{dateLabel(request.pickupAt, true)}</strong></div><div><span>Actual collection</span><strong>{collectionTime ? dateLabel(collectionTime, true) : "Not collected yet"}</strong></div><div><span>Drop-off at laundry</span><strong>{dateLabel(request.dropOffAt, true)}</strong></div><div><span>Expected delivery</span><strong>{dateLabel(request.expectedDeliveryAt || request.expectedAt, true)}</strong></div><div><span>Recorded weight</span><strong>{request.recordedWeightKg ? `${request.recordedWeightKg} kg` : "Not recorded"}</strong></div><div><span>Return location</span><strong>{request.hostel} · Room {request.room}</strong></div></div>{isStaff && <div className="staff-edit-panel"><div className="panel-kicker">STAFF UPDATES</div><div className="staff-edit-grid"><label>Expected delivery<input type="datetime-local" value={deliveryValue} min={minDelivery} max={maxDelivery} disabled={!collectionTime} onChange={(event) => setDeliveryValue(event.target.value)}/><small>{collectionTime ? "Choose a time from collection through the next 7 days." : "Advance this batch to Collected before setting delivery."}</small></label><button type="button" className="button button-secondary" disabled={!collectionTime || !deliveryValue} onClick={saveDelivery}>Save delivery</button><label>Recorded weight (kg)<input type="number" min="0.01" max="100" step="0.01" value={weightValue} onChange={(event) => setWeightValue(event.target.value)}/><small>Positive values up to 100 kg.</small></label><button type="button" className="button button-secondary" disabled={weightValue === ""} onClick={saveWeight}>Save weight</button></div></div>}{isStaff && request.deliveryUpdates?.length > 0 && <div className="delivery-history"><div className="panel-kicker">DELIVERY DATE HISTORY</div>{request.deliveryUpdates.map((update) => <div className="delivery-history-row" key={update.id}><div><strong>{dateLabel(update.expectedDeliveryAt, true)}</strong><span>{dateLabel(update.changedAt, true)} · {update.staff?.name || "Staff"}</span></div><Badge tone="neutral">Updated</Badge></div>)}</div>}{request.notes && <div className="details-notes"><strong>Care notes</strong><p>{request.notes}</p></div>}<div className="details-created">Request opened {dateLabel(request.createdAt, true)} <span>·</span> tag stays with your laundry through handover</div><div className="modal-actions">{canDelete && request.status === "REQUESTED" && <button type="button" className="button button-danger" disabled={deleteBusy} onClick={() => onDelete?.(request.id)}><Trash2 size={14}/>{deleteBusy ? "Deleting…" : "Delete request"}</button>}<button className="button button-primary" onClick={onClose}>Done</button></div></div></Modal>;
}
function RequestModal({ user, onClose, onCreated }) {
    const [items, setItems] = useState([{ name: "", quantity: 1 }]);
    const [pickupAt, setPickupAt] = useState(displayDateTimeOffset(2));
    const [dropOffAt, setDropOffAt] = useState(displayDateTimeOffset(4));
    const [expectedAt, setExpectedAt] = useState(displayDateTimeOffset(24 * 8));
    const [notes, setNotes] = useState("");
    const [error, setError] = useState("");
    const mutation = useMutation({ mutationFn: (body) => api("/api/requests", { method: "POST", body: JSON.stringify(body) }), onSuccess: onCreated, onError: (e) => setError(e.message) });
    const submit = (event) => {
        event.preventDefault();
        setError("");
        const payload = { items, pickupAt: new Date(pickupAt).toISOString(), dropOffAt: new Date(dropOffAt).toISOString(), expectedAt: new Date(expectedAt).toISOString(), notes };
        const parsed = requestSchema.safeParse(payload);
        if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? "Review the collection details.");
            return;
        }
        const scheduleError = validateRequestSchedule(parsed.data, new Date());
        if (scheduleError) {
            setError(scheduleError);
            return;
        }
        mutation.mutate(parsed.data);
    };
    return <Modal title="Plan a laundry collection" eyebrow="NEW LAUNDRY REQUEST" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="profile-recap"><span className="avatar">{user.name.charAt(0)}</span><div><strong>{user.name}</strong><span>{user.hostel} · Room {user.room} · {user.studentId}</span></div><span className="verified-chip"><ShieldCheck size={13}/>Verified profile</span></div><fieldset className="form-fieldset"><legend>What’s going in the wash?</legend><p className="field-hint">Add every clothing type to this one collection. Choose a suggestion or type a custom item name, then set its quantity.</p><datalist id="laundry-item-suggestions"><option value="T-shirt"/><option value="Shirt"/><option value="Pants"/><option value="Shorts"/><option value="Jeans"/><option value="Socks"/><option value="Bedsheet"/><option value="Pillowcase"/><option value="Towel"/><option value="Hoodie"/><option value="Jacket"/><option value="Kurta"/></datalist><div className="item-form-list">{items.map((item, index) => <div className="item-form-row" key={index}><label className="field-grow">Item name<input list="laundry-item-suggestions" placeholder="Select or type e.g. T-shirt" value={item.name} onChange={(event) => setItems(items.map((entry, i) => i === index ? { ...entry, name: event.target.value } : entry))} required maxLength={60}/></label><label className="quantity-field">Qty<input aria-label={`Quantity for ${item.name || ("item " + (index + 1))}`} type="number" min="1" max="99" value={item.quantity} onChange={(event) => setItems(items.map((entry, i) => i === index ? { ...entry, quantity: Number(event.target.value) } : entry))} required/></label>{items.length > 1 && <button className="icon-button remove-item" type="button" aria-label={`Remove ${item.name || ("item " + (index + 1))}`} onClick={() => setItems(items.filter((_, i) => i !== index))}><X size={15}/></button>}</div>)}</div><button className="add-item" type="button" onClick={() => setItems([...items, { name: "", quantity: 1 }])}><Plus size={14}/>Add another item</button></fieldset><div className="form-two"><label>Collection window<input type="datetime-local" value={pickupAt} onChange={(event) => setPickupAt(event.target.value)} required/></label><label>Drop-off to laundry<input type="datetime-local" value={dropOffAt} onChange={(event) => setDropOffAt(event.target.value)} required/></label></div><label>Expected completion<input type="datetime-local" value={expectedAt} onChange={(event) => setExpectedAt(event.target.value)} required/><span className="field-hint">We’ll use this as your expected return time.</span></label><label>Care notes <span className="optional-label">Optional</span><textarea placeholder="Delicates, separate darks, stain to check…" rows={2} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)}/></label><div className="form-info"><PackageCheck size={15}/>A unique batch tag will be added as soon as you submit.</div>{error && <div className="form-error"><CircleHelp size={15}/>{error}</div>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={mutation.isPending}>{mutation.isPending ? <span className="spinner spinner-light"/> : <>Create laundry request <ArrowRight size={15}/></>}</button></div></form></Modal>;
}
function RequestModalWithPhotos({ user, onClose, onCreated }) {
    const [items, setItems] = useState([{ name: "", quantity: 1 }]);
    const [pickupAt, setPickupAt] = useState(displayDateTimeOffset(2));
    const [dropOffAt, setDropOffAt] = useState(displayDateTimeOffset(4));
    const [expectedAt, setExpectedAt] = useState(displayDateTimeOffset(24 * 8));
    const [notes, setNotes] = useState("");
    const [photoFiles, setPhotoFiles] = useState([]);
    const [error, setError] = useState("");
    const mutation = useMutation({
        mutationFn: (body) => api("/api/requests", { method: "POST", body: JSON.stringify(body) }),
        onSuccess: async (created) => {
            let photoError = "";
            if (photoFiles.length) {
                try {
                    await uploadLaundryPhotos(created.id, photoFiles, "STUDENT_SUBMISSION");
                } catch (uploadError) {
                    photoError = uploadError.message;
                }
            }
            onCreated(created, photoError);
        },
        onError: (requestError) => {
            setError(requestError.message);
            if (requestError.code === "WEEKLY_REQUEST_LIMIT")
                window.alert("Weekly limit reached: you can submit a maximum of 3 laundry batches this week.");
        },
    });
    const submit = (event) => {
        event.preventDefault();
        setError("");
        const payload = { items, pickupAt: new Date(pickupAt).toISOString(), dropOffAt: new Date(dropOffAt).toISOString(), expectedAt: new Date(expectedAt).toISOString(), notes };
        const parsed = requestSchema.safeParse(payload);
        if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? "Review the collection details.");
            return;
        }
        const scheduleError = validateRequestSchedule(parsed.data, new Date());
        if (scheduleError) {
            setError(scheduleError);
            return;
        }
        mutation.mutate(parsed.data);
    };
    return <Modal title="Plan a laundry collection" eyebrow="NEW LAUNDRY REQUEST" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="profile-recap"><span className="avatar">{user.name.charAt(0)}</span><div><strong>{user.name}</strong><span>{user.hostel} · Room {user.room} · {user.studentId}</span></div><span className="verified-chip"><ShieldCheck size={13}/>Verified profile</span></div><fieldset className="form-fieldset"><legend>What’s going in the wash?</legend><p className="field-hint">Add every clothing type to this one collection. Choose a suggestion or type a custom item name, then set its quantity.</p><datalist id="laundry-item-suggestions-with-photos"><option value="T-shirt"/><option value="Shirt"/><option value="Pants"/><option value="Shorts"/><option value="Jeans"/><option value="Socks"/><option value="Bedsheet"/><option value="Pillowcase"/><option value="Towel"/><option value="Hoodie"/><option value="Jacket"/><option value="Kurta"/></datalist><div className="item-form-list">{items.map((item, index) => <div className="item-form-row" key={index}><label className="field-grow">Item name<input list="laundry-item-suggestions-with-photos" placeholder="Select or type e.g. T-shirt" value={item.name} onChange={(event) => setItems(items.map((entry, itemIndex) => itemIndex === index ? { ...entry, name: event.target.value } : entry))} required maxLength={60}/></label><label className="quantity-field">Qty<input aria-label={`Quantity for ${item.name || `item ${index + 1}`}`} type="number" min="1" max="99" value={item.quantity} onChange={(event) => setItems(items.map((entry, itemIndex) => itemIndex === index ? { ...entry, quantity: Number(event.target.value) } : entry))} required/></label>{items.length > 1 && <button className="icon-button remove-item" type="button" aria-label={`Remove ${item.name || `item ${index + 1}`}`} onClick={() => setItems(items.filter((_, itemIndex) => itemIndex !== index))}><X size={15}/></button>}</div>)}</div><button className="add-item" type="button" onClick={() => setItems([...items, { name: "", quantity: 1 }])}><Plus size={14}/>Add another item</button></fieldset><div className="form-two"><label>Collection window<input type="datetime-local" value={pickupAt} onChange={(event) => setPickupAt(event.target.value)} required/></label><label>Drop-off to laundry<input type="datetime-local" value={dropOffAt} onChange={(event) => setDropOffAt(event.target.value)} required/></label></div><label>Expected completion<input type="datetime-local" value={expectedAt} onChange={(event) => setExpectedAt(event.target.value)} required/><span className="field-hint">We’ll use this as your expected return time.</span></label><label>Care notes <span className="optional-label">Optional</span><textarea placeholder="Delicates, separate darks, stain to check…" rows={2} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)}/></label><PhotoCapture files={photoFiles} setFiles={setPhotoFiles} title="Capture intake photos" hint="Add photos of the clothes you are sending. They will be linked to this batch for staff to verify."/><div className="form-info"><PackageCheck size={15}/>A unique batch tag will be added as soon as you submit.</div>{error && <div className="form-error"><CircleHelp size={15}/>{error}</div>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={mutation.isPending}>{mutation.isPending ? <span className="spinner spinner-light"/> : <>Create laundry request <ArrowRight size={15}/></>}</button></div></form></Modal>;
}
function DisputeModal({ requests, onClose, onCreated }) {
    const eligible = requests.filter((request) => request.status === "DELIVERED" || request.status === "READY");
    const [requestId, setRequestId] = useState(eligible[0]?.id ?? requests[0]?.id ?? "");
    const [itemName, setItemName] = useState("");
    const [issueType, setIssueType] = useState("Missing item");
    const [description, setDescription] = useState("");
    const [error, setError] = useState("");
    const mutation = useMutation({ mutationFn: (body) => api("/api/disputes", { method: "POST", body: JSON.stringify(body) }), onSuccess: onCreated, onError: (e) => setError(e.message) });
    const selected = requests.find((request) => request.id === requestId);
    const submit = (event) => {
        event.preventDefault();
        const parsed = disputeSchema.safeParse({ requestId, itemName, issueType, description });
        if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? "Review the report.");
            return;
        }
        mutation.mutate(parsed.data);
    };
    return <Modal title="Let’s make this right" eyebrow="REPORT AN ISSUE" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="report-intro"><div className="report-intro-icon"><FileWarning size={20}/></div><p>Tell us what came back differently. Your report will stay linked to its batch while we investigate.</p></div>{requests.length === 0 ? <div className="empty-report-message">You’ll need a laundry request before you can report an item. Create a request first.</div> : <><label>Which laundry batch?<select value={requestId} onChange={(event) => setRequestId(event.target.value)} required>{requests.map((request) => <option value={request.id} key={request.id}>{request.batchTag} · {request.hostel} · {stageLabels[request.status]}</option>)}</select></label><label>Item affected<input placeholder="e.g. White T-shirt" value={itemName} onChange={(event) => setItemName(event.target.value)} required maxLength={80}/>{selected && <span className="field-hint">Items in this batch: {itemList(selected.items).map((item) => item.name).join(", ")}</span>}</label><label>What happened?<select value={issueType} onChange={(event) => setIssueType(event.target.value)}><option>Missing item</option><option>Damaged item</option><option>Other</option></select></label><label>Tell us a little more<textarea rows={4} placeholder="Which item is missing or what damage did you notice?" value={description} onChange={(event) => setDescription(event.target.value)} required minLength={8} maxLength={1000}/></label></>}{error && <div className="form-error"><CircleHelp size={15}/>{error}</div>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={mutation.isPending || requests.length === 0}>{mutation.isPending ? <span className="spinner spinner-light"/> : <>Send report <ArrowRight size={15}/></>}</button></div></form></Modal>;
}
function Modal({ title, eyebrow, onClose, children }) {
    return <div className="modal-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget)
                onClose();
        }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header className="modal-header"><div><div className="panel-kicker">{eyebrow}</div><h2 id="modal-title">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19}/></button></header>{children}</section></div>;
}
