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
  $("forgotPassword").addEventListener("click", () => setMode("recovery"));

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
      await loadAdmin();
    } else $("adminPanel").classList.add("hidden");
  };
  const loadAdmin = async () => {
    const box = $("adminContent");
    box.textContent = "جارٍ تحميل بيانات الإدارة…";
    const [profiles, subscriptions] = await Promise.all([
      client.from("profiles").select("id,display_name,role,created_at").order("created_at",{ascending:false}).limit(100),
      client.from("subscriptions").select("user_id,status,plan_code,ends_at").order("created_at",{ascending:false}).limit(100)
    ]);
    if (profiles.error || subscriptions.error) {
      box.textContent = "تعذر تحميل بيانات الإدارة. تحقق من سياسات RLS وصلاحية المدير.";
      return;
    }
    box.textContent = "عدد الحسابات المعروضة: " + (profiles.data?.length || 0) + " · سجلات الاشتراك: " + (subscriptions.data?.length || 0) + ". إدارة حالة الاشتراك تتم من لوحة Supabase الآمنة حالياً، وليست من المتصفح.";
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