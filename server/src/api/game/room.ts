import { random } from "common/engine/core.ts";
import { type ApiServer } from "../server.ts";
import { Router } from "common/engine/server/server.ts";
import { GameConfig } from "common/scripts/config/config.ts";

export class RoomPlayer {
    room:Room
    id = crypto.randomUUID()

    connected:boolean=false
    name:string
    badge?:string
    constructor(room:Room,public socket: WebSocket,name:string="Player",badge?:string){
        this.room=room
        this.name=name
        this.badge=badge
    }
    send(data:any){
        this.socket.send(JSON.stringify(data))
    }
    send_snapshot(){
        this.send({
            type:"snapshot",
            code:this.room.code,
            locked:this.room.locked,
            p2p:this.room.p2p,
            leader:this.room.players_ids.indexOf(this.room.leader.id),
            self:this.room.players_ids.indexOf(this.id),
            players:this.room.players.map(p=>({
                id:p.id,
                name:p.name,
                badge:p.badge
            }))
        })
    }
}

export class Room {
    code = random.code(6,"ABCDEFGHIJKLMNOPQRSTUV1234567890")

    players: RoomPlayer[]=[]
    players_ids: string[]=[]

    current_match?: {
        address: string
        token: string
    }
    locked = false
    p2p = true

    happening=false

    constructor(public manager:RoomsManager){}
    get leader(){
        return this.players[0]
    }
    add_player(player:RoomPlayer){
        this.players.push(player)
        this.players_ids.push(player.id)
        player.socket.onmessage=(e)=>{
            this.on_message(player,JSON.parse(e.data))
        }
        player.socket.onclose=()=>{
            this.remove_player(player)
        }
    }
    remove_player(player:RoomPlayer){
        let i=this.players.indexOf(player)
        if(i!==-1){
            this.players.splice(i,1)
        }
        i=this.players_ids.indexOf(player.id)
        if(i!==-1){
            this.players.splice(i,1)
        }
        this.send_snapshot()
        if(this.players.length<=0){
            this.manager.rooms.delete(this.code)
        }
    }
    send_snapshot(){
        for(const p of this.players){
            p.send_snapshot()
        }
    }
    send(msg:any){
        for(const p of this.players){
            p.send(msg)
        }
    }
    play(settings:GameConfig){
        if(this.happening)return
        this.happening=false
        // Start The Server

        // Connect The Players
    }
    on_message(player:RoomPlayer,msg:any){
        switch(msg.type){
            case "connect":{
                if(player.connected)return
                player.connected=true
                player.badge=msg.badge
                player.name=msg.name
                this.send_snapshot()
                break
            }
            case "kick":{
                if(player!==this.leader)return
                const target=this.players.find(v=>v.id===msg.id)
                if(!target)return
                if(target===this.leader)return
                target.socket.close()
                break
            }
            case "set_p2p":{
                if(player!==this.leader)return
                this.p2p=!!msg.value
                this.send_snapshot()
                break
            }
            case "play":{
                if(player!==this.leader)return
                this.play(msg.settings??{mode:"normal"})
                break
            }
        }
    }
}
export class RoomsManager {
    rooms = new Map<string,Room>()

    constructor(public api:ApiServer){}

    create(){
        const room = new Room(this)
        this.rooms.set(room.code,room)
        return room
    }
    routes(router:Router){
        router.route("/create",(req)=>{
            const ws=this.api.server.default_handlers.websocket(req)
            if(!ws.socket){
                return ws.response
            }
            ws.socket.onopen=()=>{
                const room=this.create()
                const player = new RoomPlayer(room,ws.socket!)
                room.add_player(player)
            }
            return ws.response
        })
        router.route("/join",async (req)=>{
            const url = new URL(req.url)
            const code = url.searchParams.get("code")
            if(!code){
                return new Response("missing code",{
                    status:400
                })
            }
            const group=this.rooms.get(code)
            if(!group){
                return new Response("group not found",{
                    status:404
                })
            }
            if(group.locked){
                return new Response("group locked",{
                    status:403
                })
            }
            const ws=this.api.server.default_handlers.websocket(req)
            if(!ws.socket){
                return ws.response
            }
            ws.socket.onopen=()=>{
                const player = new RoomPlayer(group,ws.socket!)
                group.add_player(player)
            }
            return ws.response
        })
    }
}