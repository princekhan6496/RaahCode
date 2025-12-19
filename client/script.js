function get(id){ return document.getElementById(id) }
function go(p){ location.href = p }
function back(){ history.back() }

function genRoom(){
  return Math.random().toString(36).substring(2,10)
}

/* ================= NAME PAGE ================= */
if(get("nameBtn")){
  get("nameBtn").onclick = () => {
    const name = get("nameInput").value.trim()
    if(!name) return

    localStorage.setItem("name", name)

    const params = new URLSearchParams(location.search)
    if(params.get("room") && params.get("pass")){
      localStorage.setItem("roomId", params.get("room"))
      localStorage.setItem("password", params.get("pass"))
      localStorage.setItem("mode","team")
      go("team.html")
    } else {
      go("mode.html")
    }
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

  if(!localStorage.getItem("name")){
    go("index.html")
  }

  const socket = io()

  get("roomInput").value = localStorage.getItem("roomId") || ""
  get("passInput").value = localStorage.getItem("password") || ""

  get("generateBtn").onclick = () => {
    get("roomInput").value = genRoom()
  }

  get("copyBtn").onclick = () => {
    navigator.clipboard.writeText(get("roomInput").value)
      .then(()=>alert("Room ID copied"))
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
if(get("map")){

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
  let panelOpen = true

  let routeSummary = null
  let destinationLatLng = null

  const map = L.map("map").setView([20.59,78.96],5)
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map)

  /* Hide team UI in individual mode */
  if(mode === "individual"){
    get("inviteBtn").style.display = "none"
    get("membersPanel").style.display = "none"
  }

  /* Join room only in team mode */
  if(mode === "team"){
    socket.emit("join-room",{ roomId, password, name })
  }

  /* Exit */
  get("exitBtn").onclick = () => {
    localStorage.clear()
    go("index.html")
  }

  /* Invite */
  if(get("inviteBtn")){
    get("inviteBtn").onclick = () => {
      const link =
        `${location.origin}/index.html?room=${roomId}&pass=${password}`
      navigator.clipboard.writeText(link)
        .then(()=>alert("Invite link copied"))
    }
  }

  /* Toggle members panel */
  get("togglePanel").onclick = () => {
    panelOpen = !panelOpen
    get("membersList").style.display = panelOpen ? "block" : "none"
    get("togglePanel").innerText = panelOpen ? "−" : "+"
  }

  socket.on("admin-status", a => isAdmin = a)

  /* Location updates */
  navigator.geolocation.watchPosition(p => {
    myPos = { lat:p.coords.latitude, lng:p.coords.longitude }

    if(mode === "team"){
      socket.emit("location-update", myPos)
    }

    if(routeSummary && destinationLatLng){
      updateDistanceUI(myPos)
    }
  })

  /* Kicked */
  socket.on("kicked", () => {
    alert("You were removed by admin")
    localStorage.clear()
    go("index.html")
  })

  /* Users + members panel */
  socket.on("room-users", users => {

    if(mode !== "team") return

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

    const list = get("membersList")
    list.innerHTML = ""

    const ids = Object.keys(users)
    ids.forEach(id => {
      const li = document.createElement("li")
      let label = users[id].name

      if(id === socket.id) label += " (You)"
      if(id === ids[0]) label += " [Admin]"

      li.textContent = label

      if(isAdmin && id !== socket.id){
        const btn = document.createElement("button")
        btn.textContent = "Kick"
        btn.className = "kickBtn"
        btn.onclick = () => socket.emit("kick-user", id)
        li.appendChild(btn)
      }
      list.appendChild(li)
    })
  })

  /* Map click */
  map.on("click", e => {

    if(!myPos) return

    if(route) map.removeControl(route)

    if(mode === "individual"){
      route = L.Routing.control({
        waypoints:[myPos, e.latlng],
        addWaypoints:false,
        draggableWaypoints:false,
        show:false
      })
      .on("routesfound", ev => {
        routeSummary = ev.routes[0].summary
        destinationLatLng = e.latlng
        updateDistanceUI(myPos)
      })
      .addTo(map)
    }

    if(mode === "team" && isAdmin){
      socket.emit("set-destination", e.latlng)
    }
  })

  socket.on("room-destination", d => {

    if(route) map.removeControl(route)
    if(destMarker) map.removeLayer(destMarker)

    destMarker = L.marker(d).addTo(map)

    route = L.Routing.control({
      waypoints:[myPos, d],
      addWaypoints:false,
      draggableWaypoints:false,
      show:false
    })
    .on("routesfound", ev => {
      routeSummary = ev.routes[0].summary
      destinationLatLng = d
      updateDistanceUI(myPos)
    })
    .addTo(map)
  })

  /* Distance + ETA */
  function updateDistanceUI(currentPos){

    const current = L.latLng(currentPos.lat, currentPos.lng)
    const dest = L.latLng(destinationLatLng.lat, destinationLatLng.lng)

    const remainingMeters = current.distanceTo(dest)
    const remainingKm = (remainingMeters / 1000).toFixed(2)

    const speed = 10
    const remainingSeconds = remainingMeters / speed
    const remainingMinutes = Math.max(1, Math.round(remainingSeconds / 60))

    const eta = new Date(Date.now() + remainingSeconds * 1000)
    const etaStr = eta.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    })

    const box = get("distanceBox")
    box.innerHTML =
      `📍 Remaining: ${remainingKm} km<br>` +
      `⏱ ETA: ${remainingMinutes} min (${etaStr})`

    box.classList.remove("hidden")
  }
}
