import { type P2PSignaling, type SignalMessage } from "common/engine/core.ts";
import { type GameConfig } from "common/scripts/config/config.ts";
import { type Application } from "./app.ts";
import { play_events } from "../scenes/play/scene.ts";

export interface RoomPlayerInfo{
    id:string
    name:string
    badge?:string
}
export interface RoomSnapshot{
    type:"snapshot"
    code:string
    locked?:boolean
    request?:boolean
    p2p?:boolean
    happening?:boolean
    leader:number
    self:number
    host:number
    players:RoomPlayerInfo[]
}
export type RoomMessage=RoomSnapshot|{
    type:"start"
    config:GameConfig
    ice:RTCIceServer[]
}|{
    type:"join_host"
    ice:RTCIceServer[]
}|{
    type:"signal"
    signal:SignalMessage
}|{
    type:"end"
}

export class RoomClient implements P2PSignaling{
    socket:WebSocket
    snapshot?:RoomSnapshot
    on_signal?:(m:SignalMessage)=>void
    on_snapshot?:(s:RoomSnapshot)=>void
    on_close?:(had_snapshot:boolean)=>void
    on_error?:(error:unknown)=>void
    in_game:boolean=false

    constructor(public app:Application,path:"create"|"join",code?:string){
        const url=new URL(`http${app.api_url}/rooms/${path}`,location.href)
        url.protocol=url.protocol==="https:"?"wss:":"ws:"
        if(code)url.searchParams.set("code",code)
        this.socket=new WebSocket(url)
        this.socket.onopen=()=>{
            this.send({
                type:"connect",
                name:app.save.settings.get_var("loadout_name"),
                badge:app.save.settings.get_var("loadout_badge"),
            })
        }
        this.socket.onmessage=(e)=>{
            let msg:RoomMessage
            try{
                msg=JSON.parse(e.data)
            }catch{
                return
            }
            this.on_message(msg)
        }
        this.socket.onclose=()=>{
            this.unbind()
            this.on_close?.(!!this.snapshot)
        }
        this.app.play_scene.events.on(play_events.closed,this.on_game_closed)
        this.app.play_scene.events.on(play_events.disconnected,this.on_game_disconnected)
    }
    get connected():boolean{
        return this.socket.readyState===this.socket.OPEN
    }
    get is_leader():boolean{
        return !!this.snapshot&&this.snapshot.self===this.snapshot.leader
    }
    get is_host():boolean{
        return !!this.snapshot&&this.snapshot.self===this.snapshot.host
    }
    send(msg:Record<string,unknown>){
        if(this.connected)this.socket.send(JSON.stringify(msg))
    }
    send_signal(m:SignalMessage){
        this.send({type:"signal",signal:m})
    }
    play(config:GameConfig){
        this.send({type:"play",config})
    }
    kick(id:string){
        this.send({type:"kick",id})
    }
    set_p2p(value:boolean){
        this.send({type:"set_p2p",value})
    }
    set_locked(locked:boolean){
        this.send({type:"set_locked",locked})
    }
    set_request(request:boolean){
        this.send({type:"set_request",request})
    }
    close(){
        this.unbind()
        this.socket.close()
    }
    unbind(){
        this.app.play_scene.events.off(play_events.closed,this.on_game_closed)
        this.app.play_scene.events.off(play_events.disconnected,this.on_game_disconnected)
        if(this.app.room===this)this.app.room=undefined
    }

    on_game_closed=()=>{
        if(!this.in_game)return
        this.in_game=false
        if(this.is_host)this.send({type:"end"})
    }
    on_game_disconnected=async()=>{
        if(!this.in_game||this.is_host)return
        this.app.scene=this.app.menu_scene
        await this.app.play_scene.close()
    }
    async on_message(msg:RoomMessage){
        switch(msg.type){
            case "snapshot":
                this.snapshot=msg
                this.on_snapshot?.(msg)
                break
            case "signal":
                this.on_signal?.(msg.signal)
                break
            case "start":
                await this.start_host(msg.config,msg.ice)
                break
            case "join_host":
                await this.join_host(msg.ice)
                break
            case "end":
                break
        }
    }
    async start_host(config:GameConfig,ice:RTCIceServer[]){
        try{
            this.app.scene=this.app.loading_scene
            await this.app.play("worker",{config})
            this.app.play_scene.host_p2p(this,ice)
            this.in_game=true
            this.send({type:"host_ready"})
        }catch(e){
            this.in_game=false
            this.send({type:"end"})
            this.app.scene=this.app.menu_scene
            await this.app.play_scene.close()
            this.on_error?.(e)
        }
    }
    async join_host(ice:RTCIceServer[]){
        try{
            this.app.scene=this.app.loading_scene
            await this.app.play("p2p",{signal:this,ice})
            this.in_game=true
        }catch(e){
            this.in_game=false
            this.app.scene=this.app.menu_scene
            await this.app.play_scene.close()
            this.on_error?.(e)
        }
    }
}