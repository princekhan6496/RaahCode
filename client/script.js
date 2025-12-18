function get(id){ return document.getElementById(id) }
function go(p){ location.href = p }
function back(){ history.back() }

/* NAME */
if(get("nameBtn")){
  get("nameBtn").onclick=()=>{
    if(!nameInput.value) return
    localStorage.setItem("name",nameInput.value)
    go("mode.html")
  }
}

/* MODE */
if(get("individualBtn")){
  individualBtn.onclick=()=>{
    localStorage.setItem("mode","individual")
    go("map.html")
  }
  teamBtn.onclick=()=>go("team.html")
}

/* TEAM */
if(get("joinBtn")){
  const socket=io()
  joinBtn.onclick=()=>{
    loading.classList.remove("hidden")
    socket.emit("join-room",{
      roomId:roomInput.value,
      password:passInput.value,
      name:localStorage.getItem("name")
    })
  }
  socket.on("error-msg",msg=>{
    error.innerText=msg
    loading.classList.add("hidden")
  })
  socket.on("room-users",()=>{
    localStorage.setItem("mode","team")
    go("map.html")
  })
}

/* MAP */
if(get("map")){
  const socket=io()
  const mode=localStorage.getItem("mode")
  const name=localStorage.getItem("name")

  let isAdmin=false,myPos=null,markers={},route=null,destMarker=null

  const map=L.map("map").setView([20.59,78.96],5)
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map)

  exitBtn.onclick=()=>{ localStorage.clear(); go("index.html") }

  socket.emit("join-room",{
    roomId:localStorage.getItem("roomId"),
    password:localStorage.getItem("password"),
    name
  })

  socket.on("admin-status",a=>isAdmin=a)

  navigator.geolocation.watchPosition(p=>{
    myPos={lat:p.coords.latitude,lng:p.coords.longitude}
    socket.emit("location-update",myPos)
  })

  socket.on("room-users",users=>{
    for(let id in markers)
      if(!users[id]){ map.removeLayer(markers[id]); delete markers[id] }

    for(let id in users){
      const u=users[id]
      if(u.lat==null) continue
      if(!markers[id]){
        markers[id]=L.marker([u.lat,u.lng],{
          icon:L.divIcon({
            html:`<div class="marker-name">${u.name}</div>📍`,
            iconAnchor:[15,30]
          })
        }).addTo(map)
      } else markers[id].setLatLng([u.lat,u.lng])
    }
  })

  map.on("click",e=>{
    if(mode==="individual"){
      if(route) map.removeControl(route)
      route=L.Routing.control({
        waypoints:[myPos,e.latlng],
        show:false
      }).addTo(map)
    }
    if(mode==="team" && isAdmin){
      socket.emit("set-destination",e.latlng)
    }
  })

  socket.on("room-destination",d=>{
    if(route) map.removeControl(route)
    if(destMarker) map.removeLayer(destMarker)
    destMarker=L.marker(d).addTo(map)
    route=L.Routing.control({
      waypoints:[myPos,d],
      show:false
    }).addTo(map)
  })
}
