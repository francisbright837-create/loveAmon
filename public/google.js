(async function () {
  const box = document.getElementById("auth-section");
  if (!box || localStorage.getItem("token")) return;
  const { clientId } = await (await fetch("/api/google/config")).json();
  if (!clientId) return;

  const holder = document.createElement("div");
  holder.style.cssText = "display:flex;justify-content:center;margin:16px 0";
  document.getElementById("auth-form").after(holder);

  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.onload = () => {
    google.accounts.id.initialize({
      client_id: clientId,
      callback: async ({ credential }) => {
        const res = await fetch("/api/google", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ credential })
        });
        const data = await res.json();
        if (!res.ok) return alert(data.message);
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        location.reload();
      }
    });
    google.accounts.id.renderButton(holder, { theme: "outline", size: "large", text: "continue_with" });
  };
  document.head.append(script);
})();
