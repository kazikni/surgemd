import { DynamicStream, gel_events, InvalidPacket, Numeric, Packet, Replay, ReplayFrame, replay_frame_type, type StreamSignalPacket } from "common/engine/core.ts";
import { InputEventType, InputKeyEvent, Key, ToggleElement } from "common/engine/web.ts";
import { game_version } from "common/scripts/config/config.ts";
import { create_loading_request, decode_loading_request, type LoadingRequest } from "common/scripts/net/main_packet.ts";
import { make_packet_manager } from "common/scripts/net/packet_manager.ts";
import { GameGELO } from "../gel.ts";
import { type PlayScene } from "../../scenes/play/scene.ts";

function download_replay(replay:Replay){
    const url=URL.createObjectURL(new Blob([replay.encode() as Uint8Array<ArrayBuffer>],{type:"application/octet-stream"}))
    const a=document.createElement("a")
    a.href=url
    a.download=`replay_${new Date(replay.meta.date).toISOString().replace(/[:.]/g,"-")}.repl`
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export class ReplayRecorder extends GameGELO{
    declare scene:PlayScene
    replay:Replay=new Replay({game_version,ntps:32,date:Date.now()})
    private stream=new DynamicStream(4096)
    private manager=make_packet_manager()
    private elapsed=0
    private _f1?:(packets:Packet[],dt:number)=>void

    constructor(){
        super()
        this.name_id="recorder"
        this.son(gel_events.registry,"on_registry")
        this.son(gel_events.unregistry,"on_unregistry")
    }
    on_registry(){
        this.replay.meta.ntps=this.scene.ntps
        this._f1=(packets,dt)=>this.record(packets,dt)
        this.app.events.on("packet_processing",this._f1)
    }
    record(packets:Packet[],dt:number){
        this.elapsed+=dt
        if(packets.length===0)return
        this.stream.clear()
        for(const p of packets)this.manager.encode(p,this.stream)
        this.replay.add_frame(this.stream,this.elapsed)
        this.elapsed=0
    }
    on_unregistry(){
        if(this._f1)this.app.events.off("packet_processing",this._f1)
        this._f1=undefined
        if(this.elapsed>0){
            this.stream.clear()
            this.replay.add_frame(this.stream,this.elapsed)
        }
        download_replay(this.replay)
    }
}

const speeds=[0.05,0.1,0.25,0.5,0.75,1,2,3,4,5,8,10]
export class ReplayWatcher extends GameGELO{
    declare scene:PlayScene
    replay?:Replay
    manager=make_packet_manager()

    index:number=0
    time:number=0
    next:number=0
    speed:number=1
    playing:boolean=false

    hud:HTMLDivElement=document.createElement("div")
    picker?:HTMLInputElement
    private _f1?:(e:InputKeyEvent)=>void

    constructor(replay?:Replay){
        super()
        this.replay=replay
        this.son(gel_events.registry,"on_registry")
        this.son(gel_events.unregistry,"on_unregistry")
        this.son(gel_events.tick,"on_tick")
        this.hud.style.cssText="position:fixed;left:12px;bottom:12px;z-index:1000;color:#fff;font:14px monospace;background:#0008;padding:6px 10px;border-radius:4px;pointer-events:none;white-space:pre"
    }
    on_registry(){
        document.body.appendChild(this.hud)
        this._f1=this.on_input.bind(this)
        this.app.input.listener.on(InputEventType.KeyDown,this._f1)
        if(this.replay)this.load(this.replay).catch((e)=>console.error(e))
        else this.ask_file()
    }
    on_unregistry(){
        if(this._f1)this.app.input.listener.off(InputEventType.KeyDown,this._f1)
        this.hud.remove()
        this.picker?.remove()
        this.app.clock.time_scale=1
    }
    ask_file(){
        const picker=document.createElement("input")
        picker.id="replay-watcher-file"
        picker.type="file"
        picker.accept=".repl"
        picker.style.cssText="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:1001;color:#fff;font:16px sans-serif;background:#000a;padding:24px;border-radius:8px"
        picker.onchange=async()=>{
            const file=picker.files?.[0]
            if(!file)return
            try{
                await this.load(Replay.decode(await file.arrayBuffer()))
                picker.remove()
                this.picker=undefined
            }catch(e){
                console.error(e)
                alert(String(e))
            }
        }
        document.body.appendChild(picker)
        this.picker=picker
    }
    get_loading_request(replay:Replay):LoadingRequest{
        const frame=replay.frames[0]
        if(frame?.type===replay_frame_type.packets){
            frame.packets.index=0
            for(let p=this.manager.decode(frame.packets);!(p instanceof InvalidPacket);p=this.manager.decode(frame.packets)){
                if(p.Name==="loading")return decode_loading_request(this.app.definitions,(p as StreamSignalPacket).stream)
            }
        }
        const request=create_loading_request()
        request.textures.push("/assets/kspr/common")
        return request
    }
    async load(replay:Replay){
        this.replay=undefined
        this.hud.textContent="Loading"
        await this.app.load_request(this.get_loading_request(replay))
        if(!this.hud.isConnected)return
        this.replay=replay
        this.scene.ntps=replay.meta.ntps
        this.restart()
        this.set_playing(true)
    }
    on_input(input:InputKeyEvent){
        if(!this.replay)return
        switch(input.key){
            case Key.Space:
                if(this.index>=this.replay.frames.length){
                    this.seek(0)
                    this.set_playing(true)
                }else{
                    this.set_playing(!this.playing)
                }
                break
            case Key.A:
            case Key.Arrow_Left:
                this.seek(this.time-1)
                break
            case Key.D:
            case Key.Arrow_Right:
                this.seek(this.time+1)
                break
            case Key.W:
                this.set_speed(speeds[Math.min(speeds.indexOf(this.speed)+1,speeds.length-1)])
                break
            case Key.S:
                this.set_speed(speeds[Math.max(speeds.indexOf(this.speed)-1,0)])
                break
            case Key.E:
                this.set_speed(1)
                break
            case Key.R:
                this.seek(0)
                this.set_playing(true)
                break
            case Key.T:{
                ToggleElement(this.hud)
            }
        }
    }
    set_speed(speed:number){
        this.speed=speed
        this.set_playing(this.playing)
    }
    set_playing(playing:boolean){
        this.playing=playing
        this.app.clock.time_scale=playing?this.speed:0.000001
    }
    restart(){
        const s=this.scene
        s.set_active(undefined)
        s.active_id=undefined
        s.objects.clear()
        s.particles.clear()
        for(const id in s.gelo.net_id){
            const gelo=s.gelo.net_id[id]
            if(gelo!==this)s.gelo.unregistry(gelo)
        }
        s.packets_queue.length=0
        this.index=0
        this.time=0
        this.next=this.replay?.frames[0]?.duration??0
    }
    push_frame(frame:ReplayFrame){
        if(frame.type!==replay_frame_type.packets)return
        frame.packets.index=0
        for(let p=this.manager.decode(frame.packets);!(p instanceof InvalidPacket);p=this.manager.decode(frame.packets)){
            this.scene.packets_queue.push(p)
        }
    }
    advance(time:number,silent:boolean=true){
        const frames=this.replay!.frames
        while(this.index<frames.length&&this.next<=time){
            const frame=frames[this.index]
            this.push_frame(frame)
            this.index++
            const duration=frames[this.index]?.duration??0
            this.next+=duration
            if(silent){
                this.scene.global_interpolation=1
                this.scene.process_packets()
                this.scene.packets_queue.length=0
                this.app.clock.tick(duration)
                this.scene.objects.apply_destroy_queue()
            }
        }
    }
    seek(time:number){
        if(!this.replay)return
        time=Numeric.clamp(time,0,this.replay.duration)
        if(time<this.time)this.restart()
        const unlocked=this.app.sounds.unlocked
        this.app.sounds.unlocked=false
        this.advance(time,true)
        this.app.sounds.unlocked=unlocked
        this.scene.particles.clear()
        this.time=time
    }
    on_tick(dt:number){
        if(!this.replay)return
        if(this.playing){
            this.time=Math.min(this.time+dt,this.replay.duration)
            this.advance(this.time,false)
            if(this.index>=this.replay.frames.length)this.set_playing(false)
        }
        const fmt=(t:number)=>`${Math.floor(t/60)}:${Math.floor(t%60).toString().padStart(2,"0")}`
        this.hud.textContent=`${this.playing?"PLAY ":"PAUSE"} ${this.speed}x  ${fmt(this.time)} / ${fmt(this.replay.duration)}\nSpace Play/Pause  A -1s  D +2s  W/S Speed  E 1x  R Reset T Toggle HUD`
    }
}
