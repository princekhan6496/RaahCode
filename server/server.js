const express = require("express")
const http = require("http")
const { Server } = require("socket.io")
const path = require("path")
const helmet = require("helmet")

const app = express()
const server = http.createServer(app)
const io = new Server(server)

/* ===== SECURITY (CSP FIXED) ===== */
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://unpkg.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com"],
        imgSrc: [
          "'self'",
          "data:",
          "blob:",
          "https://*.tile.openstreetmap.org",
          "https://unpkg.com"
        ],
        connectSrc: [
          "'self'",
          "ws:",
          "wss:",
          "https://router.project-osrm.org"
        ]
      }
    }
  })
)

app.use(express.static(path.join(__dirname, "../client")))

const rooms = {}

io.on("connection", socket => {

  let lastUpdate = 0

  socket.on("join-room", ({ roomId, password, name }) => {

    if (!rooms[roomId]) {
      rooms[roomId] = {
        password,
        admin: socket.id,
        users: {}
      }
    }

    if (rooms[roomId].password !== password) {
      socket.emit("error-msg", "Wrong Room ID or Password")
      return
    }

    socket.join(roomId)
    socket.roomId = roomId

    rooms[roomId].users[socket.id] = {
      name,
      lat: null,
      lng: null
    }

    socket.emit("admin-status", socket.id === rooms[roomId].admin)
    io.to(roomId).emit("room-users", rooms[roomId].users)
  })

  socket.on("location-update", ({ lat, lng }) => {
    const now = Date.now()
    if (now - lastUpdate < 1000) return
    lastUpdate = now

    const room = rooms[socket.roomId]
    if (!room) return

    room.users[socket.id].lat = lat
    room.users[socket.id].lng = lng

    io.to(socket.roomId).emit("room-users", room.users)
  })

  socket.on("kick-user", targetId => {
    const room = rooms[socket.roomId]
    if (!room) return
    if (socket.id !== room.admin) return

    if (room.users[targetId]) {
      io.to(targetId).emit("kicked")
      delete room.users[targetId]
      io.to(socket.roomId).emit("room-users", room.users)
    }
  })

  socket.on("set-destination", dest => {
    const room = rooms[socket.roomId]
    if (!room) return
    if (socket.id !== room.admin) return
    io.to(socket.roomId).emit("room-destination", dest)
  })

  socket.on("disconnect", () => {
    const room = rooms[socket.roomId]
    if (!room) return

    delete room.users[socket.id]

    if (socket.id === room.admin) {
      const ids = Object.keys(room.users)
      room.admin = ids.length ? ids[0] : null
      if (room.admin) {
        io.to(room.admin).emit("admin-status", true)
      }
    }

    io.to(socket.roomId).emit("room-users", room.users)

    if (Object.keys(room.users).length === 0) {
      delete rooms[socket.roomId]
    }
  })
})

const PORT = process.env.PORT || 3000
server.listen(PORT, () =>
  console.log(`Server running at http://localhost:${PORT}`)
)
