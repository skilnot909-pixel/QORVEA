(() => {
  const $ = (id) => document.getElementById(id);
  let client = null;
  let mode = "login";
  const say = (message, good = false) => {
    $("authMessage").textContent = message;
    $("authMessage").className = "message " + (good ? "ok" : "bad");
  };
  const setMode = (next) => {
    mode = next;
    $("nameWrap").classList.toggle("hidden", mode !== "signup");
    $("passwordWrap").classList.toggle("hidden", mode === "recovery");
    $("password").required = mode !== "recovery";
    $("forgotPassword").classList.toggle("hidden", mode !== "login");
    $("showLogin").classList.toggle("hidden", mode === "recovery" || mode === "newpassword");
    $("showSignup").classList.toggle("hidden", mode === "recovery" || mode === "newpassword");
    $("submitAuth").textContent = mode === "signup" ? "إنشاء الحساب" : mode === "recovery" ? "إرسال رابط الاستعادة" : mode === "newpassword" ? "حفظ كلمة المرور الجديدة" : "تسجيل الدخول";
    $("password").autocomplete = mode === "signup" || mode === "newpassword" ? "new-password" : "current-password";
    $("password").placeholder = mode === "newpassword" ? "كلمة المرور الجديدة (8 أحرف على الأقل)" : "";
    say("");
  };
  $("showLogin").addEventListener("click", () => setMode("login"));
  $("showSignup").addEventListener("click", () => setMode("signup"));
  $("forgotPassword").addEventListener("click", async () => {
    if (!client) return say("الاتصال بقاعدة البيانات غير جاهز.");
    const email = $("email").value.trim();
    if (!email) { say("اكتب بريدك الإلكتروني أولاً، ثم اضغط نسيت كلمة المرور."); $("email").focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say("تحقق من صيغة البريد الإلكتروني.");
    const button = $("forgotPassword"); button.disabled = true;
    try {
      const {error} = await client.auth.resetPasswordForEmail(email, {redirectTo: window.location.origin + window.location.pathname});
      if (error) throw error;
      say("إذا كان البريد مسجلاً، أرسلنا رابط الاستعادة. افحص الوارد وSpam.", true);
    } catch (error) { say(error.message || "تعذر إرسال رابط الاستعادة."); }
    finally { button.disabled = false; }
  });

  const showSignedOut = () => {
    $("authCard").classList.remove("hidden");
    $("memberPanel").classList.add("hidden");
    $("adminPanel").classList.add("hidden");
    $("topStatus").textContent = "بوابة الأعضاء";
    $("subStatus").textContent = "غير مسجل";
  };
  const loadDashboard = async (user) => {
    $("authCard").classList.add("hidden");
    $("memberPanel").classList.remove("hidden");
    $("memberEmail").textContent = user.email || "";
    $("topStatus").textContent = "متصل بالحساب";
    $("memberTitle").textContent = "مرحباً بك في QORVEX";
    const [profileResult, subResult] = await Promise.all([
      client.from("profiles").select("display_name,role").eq("id", user.id).maybeSingle(),
      client.from("subscriptions").select("status,ends_at").eq("user_id", user.id).order("created_at", {ascending:false}).limit(1).maybeSingle()
    ]);
    if (profileResult.error) throw profileResult.error;
    if (subResult.error) throw subResult.error;
    const profile = profileResult.data;
    const sub = subResult.data;
    const active = !!sub && sub.status === "active" && (!sub.ends_at || new Date(sub.ends_at) > new Date());
    $("memberTitle").textContent = profile?.display_name ? "مرحباً " + profile.display_name : "مرحباً بك في QORVEX";
    $("memberSub").textContent = active ? "نشط" : "غير نشط";
    $("subStatus").textContent = active ? "نشط" : "غير نشط";
    $("signals").replaceChildren();
    if (active) {
      const {data, error} = await client.from("signals").select("symbol,timeframe,direction,entry_price,stop_loss,take_profit,rationale,published_at").eq("status","published").order("published_at",{ascending:false}).limit(30);
      if (error) throw error;
      if (!data?.length) $("signals").textContent = "لا توجد إشارات منشورة حالياً.";
      for (const item of (data || [])) {
        const div = document.createElement("div"); div.className = "signal";
        const title = document.createElement("strong");
        title.textContent = item.symbol + " · " + item.direction + " · " + item.timeframe;
        const detail = document.createElement("p"); detail.className = "hint";
        detail.textContent = "دخول: " + item.entry_price + " | وقف: " + (item.stop_loss ?? "—") + " | هدف: " + (item.take_profit ?? "—");
        const rationale = document.createElement("p"); rationale.className = "hint"; rationale.textContent = item.rationale;
        div.append(title, detail, rationale); $("signals").append(div);
      }
    } else {
      $("signals").textContent = "الإشارات متاحة للمشتركين ذوي الاشتراك النشط فقط.";
    }
    if (profile?.role === "admin") {
      $("adminPanel").classList.remove("hidden");
      await loadAdmin(user);
    } else $("adminPanel").classList.add("hidden");
  };
  const loadAdmin = async () => {
    const box = $("adminContent");
    box.textContent = "جارٍ تحميل بيانات الإدارة…";
    const [profiles, subscriptions] = await Promise.all([
      client.from("profiles").select("id,display_name,role,created_at").order("created_at",{ascending:false}).limit(100),
      client.from("subscriptions").select("user_id,status,plan_code,ends_at").order("created_at",{ascending:false}).limit(100)
    ]);
    if (profiles.error || subscriptions.error) throw (profiles.error || subscriptions.error);
    const members = profiles.data || [];
    const select = $("memberSelect"); select.replaceChildren();
    for (const member of members) {
      const option = document.createElement("option"); option.value = member.id;
      option.textContent = (member.display_name || "عضو") + " · " + member.id.slice(0,8);
      select.append(option);
    }
    box.textContent = "عدد الحسابات: " + members.length + " · سجلات الاشتراك: " + (subscriptions.data?.length || 0);
    const list = document.createElement("div");
    for (const member of members) {
      const line = document.createElement("p"); line.className = "hint";
      const current = (subscriptions.data || []).find(s => s.user_id === member.id && s.status === "active" && (!s.ends_at || new Date(s.ends_at) > new Date()));
      line.textContent = (member.display_name || "عضو") + " — " + (current ? "اشتراك نشط" : "غير مشترك") + (member.role === "admin" ? " · مدير" : "");
      list.append(line);
    }
    box.append(list);
  };
  $("signalForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!client) return;
    const button = $("signalForm").querySelector("button[type=submit]"); button.disabled = true;
    try {
      const {data:{user},error:userError} = await client.auth.getUser(); if (userError) throw userError;
      const payload = {
        symbol: $("sigSymbol").value.trim().toUpperCase(),
        timeframe: $("sigTimeframe").value.trim().toUpperCase(),
        direction: $("sigDirection").value,
        entry_price: Number($("sigEntry").value),
        stop_loss: $("sigStop").value ? Number($("sigStop").value) : null,
        take_profit: Number($("sigTarget").value),
        rationale: $("sigReason").value.trim(),
        status: "published", published_at: new Date().toISOString(), created_by: user.id
      };
      if (![payload.entry_price,payload.take_profit].every(Number.isFinite) || (payload.stop_loss !== null && !Number.isFinite(payload.stop_loss))) throw new Error("تحقق من الأسعار المدخلة.");
      const {error} = await client.functions.invoke("qorvex-admin", {body: {action: "create_signal", ...payload}}); if (error) throw error;
      $("signalForm").reset(); $("sigSymbol").value = "XAUUSD";
      boxMessage("تم نشر الإشارة للمشتركين.", true);
    } catch (error) { boxMessage(error.message || "تعذر نشر الإشارة."); }
    finally { button.disabled = false; }
  });
  $("subscriptionForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!client) return;
    const button = $("subscriptionForm").querySelector("button[type=submit]"); button.disabled = true;
    try {
      const months = Number($("subMonths").value);
      const start = new Date(); const end = new Date(start); end.setMonth(end.getMonth()+months);
      const {error} = await client.functions.invoke("qorvex-admin", {
        body: {action: "activate_subscription", user_id: $("memberSelect").value, months}
      });
      if (error) throw error;
      await loadAdmin();
      boxMessage("تم تفعيل الاشتراك.", true);
    } catch (error) { boxMessage(error.message || "تعذر تفعيل الاشتراك."); }
    finally { button.disabled = false; }
  });
  const boxMessage = (message, good = false) => {
    const box = $("adminContent"); const note = document.createElement("p");
    note.className = good ? "ok" : "bad"; note.textContent = message; box.prepend(note);
  };
  $("authForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!client) return say("الاتصال غير مُعد بعد. يجب ضبط config.js وتطبيق قاعدة البيانات أولاً.");
    const email = $("email").value.trim();
    const password = $("password").value;
    $("submitAuth").disabled = true;
    try {
      if (mode === "recovery") {
        const {error} = await client.auth.resetPasswordForEmail(email, {redirectTo: window.location.origin + window.location.pathname});
        if (error) throw error;
        say("إذا كان البريد مسجلاً، سيصلك رابط استعادة كلمة المرور. افحص الوارد والرسائل غير المرغوبة.", true);
        return;
      }
      if (mode === "newpassword") {
        const {error} = await client.auth.updateUser({password});
        if (error) throw error;
        say("تم تحديث كلمة المرور. يمكنك الآن تسجيل الدخول بها.", true);
        setMode("login");
        return;
      }
      if (mode === "signup") {
        const display_name = $("displayName").value.trim();
        if (display_name.length < 2) throw new Error("اكتب اسماً من حرفين على الأقل.");
        const {data,error} = await client.auth.signUp({email,password,options:{data:{display_name}}});
        if (error) throw error;
        if (data.session) await loadDashboard(data.user);
        else say("تم إرسال طلب إنشاء الحساب. افحص بريدك لتأكيد العنوان ثم سجّل الدخول.", true);
      } else {
        const {data,error} = await client.auth.signInWithPassword({email,password});
        if (error) throw error;
        await loadDashboard(data.user);
      }
    } catch (error) { say(error.message || "تعذر إكمال العملية."); }
    finally { $("submitAuth").disabled = false; }
  });
  $("logout").addEventListener("click", async () => {
    if (!client) return;
    await client.auth.signOut();
    showSignedOut();
  });

  const cfg = window.QORVEX_CONFIG || {};
  const configured = cfg.supabaseUrl && cfg.supabaseAnonKey &&
    !cfg.supabaseUrl.includes("YOUR_PROJECT") && !cfg.supabaseAnonKey.includes("YOUR_SUPABASE");
  if (!configured || !window.supabase?.createClient) {
    $("setupNotice").textContent = "الحسابات غير مفعّلة بعد: يلزم إنشاء مشروع Supabase، ووضع Project URL والمفتاح العام في config.js، ثم تطبيق supabase/schema.sql. لا تدخل كلمة مرورك في هذه الصفحة قبل اكتمال الإعداد.";
    $("submitAuth").disabled = true;
    say("بانتظار إعداد قاعدة البيانات الآمنة.");
    return;
  }
  client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: {persistSession:true, autoRefreshToken:true, detectSessionInUrl:true}
  });
  $("setupNotice").textContent = "اتصال قاعدة البيانات مُعد. التسجيل يتطلب تأكيد البريد الإلكتروني إذا كان مفعّلاً في Supabase.";
  // Show the password form immediately when a recovery link returns to this page.
  // Supabase will then validate/exchange the recovery token and emit PASSWORD_RECOVERY.
  const recoveryParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const hasRecoveryLink = recoveryParams.get("type") === "recovery" || recoveryParams.has("access_token") || new URLSearchParams(window.location.search).has("code");
  if (hasRecoveryLink) {
    showSignedOut();
    setMode("newpassword");
    say("تم فتح رابط الاستعادة. إذا كان الرابط صالحاً، اكتب كلمة المرور الجديدة.", true);
  }
  client.auth.getSession().then(({data,error}) => {
    if (error) return say(error.message);
    if (data.session?.user) loadDashboard(data.session.user).catch(e => say(e.message));
  });
  client.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      showSignedOut();
      setMode("newpassword");
      say("اكتب كلمة المرور الجديدة ثم اضغط حفظ.", true);
    }
    else if (event === "SIGNED_OUT" || !session) showSignedOut();
    else if (event === "SIGNED_IN") loadDashboard(session.user).catch(e => say(e.message));
  });
})();