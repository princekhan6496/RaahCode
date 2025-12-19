function get(id){ return document.getElementById(id) }
function go(p){ location.href = p }
function back(){ history.back() }

function genRoom(){
  return Math.random().toString(36).substring(2,10)
}

/* ================= NAME PAGE ================= */
if(get("nameBtn")){
  get("nameBtn").onclick = () => {
    if(!get("nameInput").value) return
    localStorage.setItem("name", get("nameInput").value)
    go("mode.html")
  }
}

/* ================= MODE PAGE ================= */
if(get("individualBtn")){
  get("individualBtn").onclick = () => {
    localStorage.setItem("mode","individual")
    go("map.html")
  }
  get("teamBtn").onclick = () => go("team.html")
}

/* ================= TEAM PAGE ================= */
if(get("joinBtn")){
  const socket = io()

  const params = new URLSearchParams(location.search)
  if(params.get("room")) get("roomInput").value = params.get("room")
  if(params.get("pass")) get("passInput").value = params.get("pass")

  get("generateBtn").onclick = () => {
    get("roomInput").value = genRoom()
  }

  get("copyBtn").onclick = () => {
    navigator.clipboard.writeText(get("roomInput").value)
      .then(() => alert("Room ID copied"))
  }

  get("joinBtn").onclick = () => {
    get("loading").classList.remove("hidden")

    socket.emit("join-room",{
      roomId: get("roomInput").value,
      password: get("passInput").value,
      name: localStorage.getItem("name")
    })
  }

  socket.on("error-msg", msg => {
    get("error").innerText = msg
    get("loading").classList.add("hidden")
  })

  socket.on("room-users", () => {
    localStorage.setItem("mode","team")
    localStorage.setItem("roomId", get("roomInput").value)
    localStorage.setItem("password", get("passInput").value)
    go("map.html")
  })
}

/* ================= MAP PAGE ================= */
if (get("map")) {

  const socket = io()

  const mode = localStorage.getItem("mode")
  const name = localStorage.getItem("name")
  const roomId = localStorage.getItem("roomId")
  const password = localStorage.getItem("password")

  let isAdmin = false
  let myPos = null
  let markers = {}
  let route = null
  let destMarker = null

  const map = L.map("map").setView([20.59,78.96],5)
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map)

  /* JOIN ROOM */
  if(mode === "team"){
    socket.emit("join-room",{ roomId, password, name })
  }

  /* EXIT */
  get("exitBtn").onclick = () => {
    localStorage.clear()
    location.href = "index.html"
  }

  /* INVITE */
  get("inviteBtn").onclick = () => {
    const link =
      `${location.origin}/team.html?room=${roomId}&pass=${password}`
    navigator.clipboard.writeText(link)
      .then(() => alert("Invite link copied"))
  }

  /* ADMIN STATUS */
  socket.on("admin-status", a => isAdmin = a)

  /* LOCATION */
  navigator.geolocation.watchPosition(p => {
    myPos = { lat: p.coords.latitude, lng: p.coords.longitude }
    socket.emit("location-update", myPos)
  })

  /* KICKED */
  socket.on("kicked", () => {
    alert("You were removed by admin")
    localStorage.clear()
    location.href = "index.html"
  })

  /* USERS + MEMBERS PANEL */
  socket.on("room-users", users => {

    /* MARKERS */
    for(let id in markers){
      if(!users[id]){
        map.removeLayer(markers[id])
        delete markers[id]
      }
    }

    for(let id in users){
      const u = users[id]
      if(u.lat == null) continue

      if(!markers[id]){
        markers[id] = L.marker([u.lat,u.lng],{
          icon:L.divIcon({
            html:`<div class="marker-name">${u.name}</div>📍`,
            iconAnchor:[15,30]
          })
        }).addTo(map)
      } else {
        markers[id].setLatLng([u.lat,u.lng])
      }
    }

    /* MEMBERS PANEL */
    const list = get("membersList")
    list.innerHTML = ""

    for(let id in users){
      const li = document.createElement("li")
      li.textContent = users[id].name

      if(isAdmin && id !== socket.id){
        const btn = document.createElement("button")
        btn.textContent = "Kick"
        btn.className = "kickBtn"
        btn.onclick = () => socket.emit("kick-user", id)
        li.appendChild(btn)
      }

      list.appendChild(li)
    }
  })

  /* MAP CLICK */
  map.on("click", e => {

    if(!myPos) return

    if(mode === "individual"){
      if(route) map.removeControl(route)
      route = L.Routing.control({
        waypoints:[myPos, e.latlng],
        show:false
      }).addTo(map)
    }

    if(mode === "team" && isAdmin){
      socket.emit("set-destination", e.latlng)
    }
  })

  /* DESTINATION */
  socket.on("room-destination", d => {

    if(route) map.removeControl(route)
    if(destMarker) map.removeLayer(destMarker)

    destMarker = L.marker(d).addTo(map)
    route = L.Routing.control({
      waypoints:[myPos, d],
      show:false
    }).addTo(map)
  })
}
