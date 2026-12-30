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
    send_snapshot(leader:boolean){
        this.send({
            type:"snapshot",
            code:this.room.code,
            p2p:this.room.p2p,
            happening:this.room.happening,
            locked:leader?this.room.locked:undefined,
            request:leader?this.room.request:undefined,
            requests:leader?this.room.requests:undefined,
            host:this.room.host?this.room.players_ids.indexOf(this.room.host.id):this.room.players_ids.indexOf(this.room.leader.id),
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
    locked=false
    request=false
    requests:undefined[]=[]
    p2p = true

    happening=false
    host?:RoomPlayer
    host_ready=false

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
            this.players_ids.splice(i,1)
        }
        if(this.happening){
            if(player===this.host)this.end()
            else this.host?.send({type:"signal",signal:{type:"leave",from:player.id}})
        }
        if(this.players.length<=0){
            this.manager.rooms.delete(this.code)
            return
        }
        this.send_snapshot()
    }
    send_snapshot(){
        for(const p of this.players){
            p.send_snapshot(p===this.leader)
        }
    }
    send(msg:any){
        for(const p of this.players){
            p.send(msg)
        }
    }
    play(config:GameConfig){
        if(this.happening||!this.p2p)return
        this.happening=true
        this.host=this.leader
        this.host_ready=false
        this.host.send({type:"start",config,ice:this.manager.api.config.game.ice})
        this.send_snapshot()
    }
    end(){
        if(!this.happening)return
        this.happening=false
        this.host=undefined
        this.host_ready=false
        this.send({type:"end"})
        this.send_snapshot()
    }
    join_host(player:RoomPlayer){
        if(!this.happening||!this.host_ready||player===this.host)return
        player.send({type:"join_host",ice:this.manager.api.config.game.ice})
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
            case "set_locked":{
                if(player!==this.leader)return
                this.locked=!!msg.locked
                player.send_snapshot(player===this.leader)
                break
            }
            case "set_request":{
                if(player!==this.leader)return
                this.request=!!msg.request
                if(!this.request){
                    this.requests.length=0
                }
                player.send_snapshot(player===this.leader)
                break
            }
            case "play":{
                if(player!==this.leader)return
                const config=msg.config
                if(typeof config!=="object"||!config||typeof config.mode!=="string")return
                this.play({mode:config.mode,settings:config.settings??{}})
                break
            }
            case "host_ready":{
                if(!this.happening||player!==this.host||this.host_ready)return
                this.host_ready=true
                for(const p of this.players)this.join_host(p)
                break
            }
            case "end":{
                if(player!==this.host)return
                this.end()
                break
            }
            case "signal":{
                if(!this.happening||!this.host||typeof msg.signal!=="object"||!msg.signal)return
                const signal={type:msg.signal.type,data:msg.signal.data}
                if(player===this.host){
                    const target=this.players.find(v=>v.id===msg.signal.to)
                    target?.send({type:"signal",signal:{...signal,from:"host"}})
                }else{
                    this.host.send({type:"signal",signal:{...signal,from:player.id}})
                }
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
            const room=this.rooms.get(code)
            if(!room){
                return new Response("room not found",{
                    status:404
                })
            }
            if(room.locked){
                return new Response("room locked",{
                    status:403
                })
            }
            const ws=this.api.server.default_handlers.websocket(req)
            if(!ws.socket){
                return ws.response
            }
            ws.socket.onopen=()=>{
                const player = new RoomPlayer(room,ws.socket!)
                room.add_player(player)
            }
            return ws.response
        })
    }
}