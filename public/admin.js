const $ = id => document.getElementById(id);
let users = [];

async function api(path, method = "GET", body) {
  const res = await fetch("/api/admin" + path, {
    method,
    headers: { "x-admin-key": $("key").value, "Content-Type": "application/json" },
    body: body && JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message);
  return data;
}

function row(table, cells) {
  const tr = table.insertRow();
  cells.forEach(c => tr.insertCell().append(c));
}

function button(label, action) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = () => action().then(load).catch(e => $("msg").textContent = e.message);
  return b;
}

function showUsers() {
  const q = $("search").value.toLowerCase();
  $("users").textContent = "";
  row($("users"), ["Name", "Email", "Gender", "Joined", "Actions"]);
  users.filter(u => (u.name + " " + u.email).toLowerCase().includes(q)).forEach(u => {
    const actions = document.createElement("span");
    actions.append(
      button(u.suspended ? "Restore" : "Suspend",
        () => api(`/users/${u._id}/suspend`, "POST", { suspended: !u.suspended })),
      button("Delete", async () => {
        if (confirm(`Permanently delete ${u.email}?`)) await api(`/users/${u._id}`, "DELETE");
      })
    );
    row($("users"), [u.name || "", u.email || "", u.gender || "",
      u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "", actions]);
  });
}

async function load() {
  try {
    const [s, list] = await Promise.all([api("/stats"), api("/users")]);
    users = list.users;
    $("msg").textContent = "";
    $("stats").textContent = `Total users: ${s.totalUsers} · New this week: ${s.newThisWeek} · Active this week: ${s.activeThisWeek}`;
    $("features").textContent = "";
    row($("features"), ["Feature", "Opens", "Users"]);
    s.features.forEach(f => row($("features"), [f._id, f.opens, f.users]));
    showUsers();
  } catch (e) {
    $("msg").textContent = e.message;
  }
}

$("load").onclick = load;
$("search").oninput = showUsers;
