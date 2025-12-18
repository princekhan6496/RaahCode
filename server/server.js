const express = require("express")
const app = express()
const http = require("http").createServer(app)
const { Server } = require("socket.io")
const path = require("path")

const io = new Server(http)
app.use(express.static(path.join(__dirname, "../client")))

const rooms = {}

io.on("connection", socket => {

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

  socket.on("location-update", loc => {
    const room = rooms[socket.roomId]
    if (!room) return

    room.users[socket.id].lat = loc.lat
    room.users[socket.id].lng = loc.lng

    io.to(socket.roomId).emit("room-users", room.users)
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
    io.to(socket.roomId).emit("room-users", room.users)

    if (Object.keys(room.users).length === 0) {
      delete rooms[socket.roomId]
    }
  })

})

http.listen(3000, () =>
  console.log("Server running → http://localhost:3000/index.html")
)
