import { BasicSocket, bridge_channel, Client, connect_p2p, DefaultSignals, GELODecoder, Numeric, P2PHost, P2PSignaling, Packet, Replay, SignalManager, type StreamSignalPacket, WorkerSocket } from "common/engine/core.ts";
import { disableContextMenuPrevent, enableContextMenuPrevent, HideElement, InputActionEvent, InputEventType, ReverbSend, ShowElement, UIRoot } from "common/engine/web.ts";
import { type JoinData, JoinPacket } from "common/scripts/net/main_packet.ts";
import { make_packet_manager } from "common/scripts/net/packet_manager.ts";
import { GameGELO, GameObject, GameScene } from "../../instances/gel.ts";
import { type Application } from "../../main/app.ts";
import { type CC_GameMap } from "../../instances/gelo/map.ts";
import { net_scene_defs } from "./netdefs.ts";
import { cc_freecam } from "../../instances/gelo/free_cam.ts";
import { FindGameData, FindGameResult } from "common/scripts/config/config.ts";
import { ReplayRecorder, ReplayWatcher } from "../../instances/gelo/replay.ts";
import { yes_no_popup } from "../menu/def.ts";
import { type ActiveObject } from "../../instances/gelo/active_object.ts";
import { type WorkerGameOptions, type WorkerMessage } from "./worker.ts";
import { AdditionalInfoUI } from "../../ui/additional_info.ts";
import { type HumanUIModule } from "../../ui/player/human_ui.ts";
import { InventoryUI } from "../../ui/player/inventory.ts";
import { BottomLeftModule } from "../../ui/player/bottom_left_container.ts";
import { MobileUI } from "../../ui/mobile.ts";
import { EmoteWheelUI } from "../../ui/player/emote_wheel.ts";
import { GameOverUI } from "../../ui/game_over.ts";
import { InformationBoxUI } from "../../ui/information_box.ts";
import { FinishAction, finish_action_signal, type GameoverPacket } from "common/scripts/net/gameover_packet.ts";
import { is_mobile } from "../../main/config.ts";

export interface PlaySceneDefs{
    objects:Record<number|string,(...args: any)=>GameObject>
    gelo:Record<number|string,(...args: any)=>GameGELO>
}

export type PlaySceneKind="none"|"worker"|"online"|"p2p"|"replay"

export type OnlineGameOptions={
    token?:string
}&({
    type:"direct"
    url?:string
}|{
    type?:"find"
    url?:string
    mode?:number
    region?:string
})
export interface P2PGameOptions{
    signal:P2PSignaling
    ice:RTCIceServer[]
}

export interface ReplayGameOptions{
    replay?:Replay
}

export const play_events={
    joined:"joined",
    active_die:"active_die",
    disconnected:"disconnected",
    closed:"closed",
}
export class PlayScene extends GameScene {
    game_div:HTMLDivElement=document.querySelector("#game") as HTMLDivElement

    declare map:CC_GameMap

    defs:PlaySceneDefs=net_scene_defs

    kind:PlaySceneKind="none"
    events=new SignalManager()

    client?:Client
    worker?:Worker
    p2p_host?:P2PHost

    active_id?:number
    active?:ActiveObject

    ui!:UIRoot<Application>
    human_ui:HumanUIModule[]=[]
    mobile_ui?:MobileUI
    emote_wheel!:EmoteWheelUI
    game_over!:GameOverUI
    information_box!:InformationBoxUI
    gelo_decoder!:GELODecoder<GameGELO>

    packets_queue:Packet[]=[]
    timeout:number=10000

    constructor(){
        super()
    }

    override on_init(){
        super.on_init()
        this.camera.visible_callback=(o)=>(o.propertys?.["all_layers"]||o.layer<=this.camera.layer)
        this.camera.aspect_lock=true

        this.gelo.make_gelo_net_cb=(tp)=>this.make_gelo(tp)
        this.ui=new UIRoot(this.app,document.querySelector("#game-ui") as HTMLDivElement)
        this.ui.init()
        this.additional_info=new AdditionalInfoUI(this)
        this.ui.add(this.additional_info)
        this.game_over=new GameOverUI(this)
        this.ui.add(this.game_over)
        this.information_box=new InformationBoxUI(this)
        this.ui.add(this.information_box)
        if(is_mobile)this.mobile_ui=new MobileUI()
        this.emote_wheel=new EmoteWheelUI()
        this.human_ui=[new InventoryUI(),new BottomLeftModule(),this.emote_wheel]
        if(this.mobile_ui)this.human_ui.push(this.mobile_ui)
        for(const m of this.human_ui)this.ui.add(m)
        this.gelo_decoder=new GELODecoder(this.gelo)
        this.app.input.listener.on(InputEventType.ActionDown,(e:InputActionEvent)=>{
            if(this.app.scene!==this||!this.client||!this.can_act)return
            if(e.action==="replay_startnstop")this.toggle_record()

            switch(e.action){
                case "replay_startnstop":this.toggle_record();break
                case "communication_mode":this.communication_mode=true;break
                case "escape":{
                    this.can_act=false
                    this.app.menu_scene.popup.popup(yes_no_popup("Exit?")).then(async(v)=>{
                        if(v)await this.exit()
                        this.can_act=true
                    })
                    break
                }
            }
        })
        this.app.input.listener.on(InputEventType.ActionUp,(e:InputActionEvent)=>{
            if(e.action==="communication_mode")this.communication_mode=false
        })
    }
    async exit(){
        this.app.scene=this.app.menu_scene
        await this.close()
    }
    finish_action(action:FinishAction){
        this.game_over.hide()
        if(action===FinishAction.Exit)this.exit()
        else this.client?.emit(finish_action_signal)
    }
    toggle_record(){
        if(this.gelo.content["recorder"]){
            this.gelo.unregistry("recorder")
        }else{
            this.gelo.registry(new ReplayRecorder(),"recorder") as ReplayRecorder
        }
    }

    override get_reverb(layer:number):ReverbSend[]|undefined{
        const r:ReverbSend[]=[]
        if(this.camera.layer!==layer)r.push(this.app.resources.get_reverb("different_floor"))
        return undefined
    }

    override make_object(type: number | string, ...args:any[]): GameObject | undefined {
        return this.defs.objects[type]?.(...args)
    }
    override make_gelo(type: number | string, ...args:any[]): GameGELO | undefined {
        const instances=this.app.definitions.instances
        const def=typeof type==="string"?instances.getFromStringSafe(type):instances.getFromNumberSafe(type)
        if(def){
            const gelo=new GameGELO()
            gelo.instance_type=def.id_number!
            for(const c of def.client?.components??[]){
                const component=typeof c==="string"?this.app.definitions.components.getFromStringSafe(c):c
                if(!component){
                    console.warn(`Component "${c}" not found for instance "${def.id_string}"`)
                    continue
                }
                gelo.add_component(component.factory?component.factory():component)
            }
            return gelo
        }
        return this.defs.gelo[type]?.(...args)
    }

    /*async local_initialize(options:WorkerGameOptions={}){
        await this.close()
        this.kind="local"
        const clients=new ClientsManager(make_packet_manager())
        const game=new Game({tps:options.tps??100,ntps:options.ntps??32},clients)
        this.game=game
        await game.init({mode:options.mode??"normal",settings:options.settings??{}})
        const [server_socket,client_socket]=clients.create_conn()
        await this.attach_client(client_socket,()=>{
            game.mainloop()
            clients.fake_connect_other_s(server_socket)
        })
    }*/
    async worker_initialize(options:WorkerGameOptions={}){
        await this.close()
        this.kind="worker"

        const worker=new Worker(new URL("./worker.ts",import.meta.url),{type:"module"})
        this.worker=worker
        worker.addEventListener("error",(e)=>console.error("[PLAY-WORKER]",e))
        const socket=new WorkerSocket(worker)
        // Without It A Game That Fails To Init Would Load Forever
        worker.addEventListener("message",(e)=>{
            if(e.data?.type==="init_error")socket.close?.()
        })
        await this.attach_client(socket,()=>{
            const msg:WorkerMessage={type:"init",options}
            worker.postMessage(msg)
        })
    }
    host_p2p(signal:P2PSignaling,ice:RTCIceServer[]){
        const worker=this.worker
        if(this.kind!=="worker"||!worker)throw new Error("P2P host needs a worker game")
        this.p2p_host?.close()
        this.p2p_host=new P2PHost(signal,ice,(_id,channel)=>{
            const port=bridge_channel(channel)
            worker.postMessage({type:"peer",port} as WorkerMessage,[port])
        })
        return this.p2p_host
    }
    async online_initialize(options:OnlineGameOptions={type:"find"}){
        let url=options.url??("http"+this.app.api_url)
        let token=options.token??undefined

        if(!options.type||options.type==="find"){
            const ghost:FindGameResult=await(await fetch(url+"/find-game",{
                method:"post",
                body:JSON.stringify({
                    mode:options.mode??0,
                    region:options.region??await this.get_region()
                } as FindGameData),
                signal: AbortSignal.timeout(4000)
            })).json()
            if(!ghost.success){
                throw new Error(`Find Game Failed: ${ghost.error}`)
            }
            url=ghost.address
            token=ghost.token
        }
        await this.close()
        this.kind="online"

        const ws=new WebSocket(url)
        ws.binaryType="arraybuffer"
        const failed=new Promise<never>((_resolve,reject)=>{
            ws.addEventListener("error",()=>reject(new Error(`${url}`)))
        })
        await Promise.race([this.attach_client(ws as unknown as BasicSocket),failed])
    }
    async p2p_initialize(options:P2PGameOptions){
        await this.close()
        this.kind="p2p"
        const socket=await connect_p2p(options.signal,options.ice)
        await this.attach_client(socket)
    }

    async replay_initialize(options:ReplayGameOptions={}){
        await this.close()
        this.kind="replay"
        this.gelo.registry(new ReplayWatcher(options.replay))
    }

    async get_region():Promise<string>{
        if(!this.app.api_public)await this.app.update_api()
        const regions=this.app.api_public?.regions??[]
        const region=this.app.save.settings.get_var("game_region") as string
        if(regions.length===0||regions.includes(region))return region
        return regions[0]
    }

    private async attach_client(socket:BasicSocket,after_create?:()=>void){
        const client=new Client(socket,make_packet_manager())
        this.client=client
        this.client.send_ping_emulation=this.app.save.settings.get_var("debug_ping_emulation")
        this.client.recev_ping_emulation=this.app.save.settings.get_var("debug_ping_emulation")

        client.on("packet",(p:Packet)=>this.packets_queue.push(p))
        client.on("ss",(p:Packet)=>this.packets_queue.push(p))
        client.on(DefaultSignals.DISCONNECT,()=>{
            if(this.client===client)this.events.emit(play_events.disconnected)
        })

        const started=client.wait("state")
        let on_disconnect=()=>{}
        const disconnected=new Promise<never>((_resolve,reject)=>{
            on_disconnect=()=>reject(new Error("Disconnected"))
            client.on(DefaultSignals.DISCONNECT,on_disconnect)
        })
        after_create?.()
        try{
            await Promise.race([started,disconnected])
        }finally{
            client.signals.off(DefaultSignals.DISCONNECT,on_disconnect)
        }
    }

    async join(data:JoinData={name:""}):Promise<void>{
        if(!this.client)throw new Error("Not Connected")
        const client=this.client
        let on_update=(_p:StreamSignalPacket)=>{}
        const joined=new Promise<void>((resolve)=>{
            on_update=(p:StreamSignalPacket)=>{
                const [full]=p.stream.read_boolean_group()
                p.stream.index=0
                if(!full)return
                client.signals.off("update",on_update)
                resolve()
            }
            client.on("update",on_update)
        })
        let on_disconnect=()=>{}
        const disconnected=new Promise<never>((_resolve,reject)=>{
            on_disconnect=()=>reject(new Error("Join Failed"))
            client.on(DefaultSignals.DISCONNECT,on_disconnect)
        })
        client.emit_packet(new JoinPacket(data))

        try{
            await Promise.race([joined,disconnected])
        }finally{
            client.signals.off(DefaultSignals.DISCONNECT,on_disconnect)
            client.signals.off("update",on_update)
        }
        this.events.emit(play_events.joined)
    }
    free_cam(){
        const o=new GameGELO()
        o.add_component(cc_freecam)
        this.gelo.registry(o)
        return o
    }

    set_active(obj?:ActiveObject){
        if(this.active===obj)return
        this.active?.release_active?.()
        this.active=obj
        obj?.append_active?.()
    }

    async close(){
        if(this.kind==="none")return
        const client=this.client
        this.client=undefined
        client?.disconnect()
        this.p2p_host?.close()
        this.p2p_host=undefined
        if(this.worker){
            this.worker.terminate()
            this.worker=undefined
        }
        this.game_over.hide()
        this.set_active(undefined)
        this.active_id=undefined
        this.communication_mode=false

        this.clear()
        for(const id of Object.keys(this.gelo.content)){
            this.gelo.unregistry(id)
        }

        this.kind="none"
        this.events.emit(play_events.closed)
        this.packets_queue.length=0
        await Promise.resolve()
    }

    override on_set(): void {
        super.on_set()
        ShowElement(this.game_div)
        ShowElement(this.app.renderer.canvas)

        this.camera.lighting.shadows_enabled=this.app.save.settings.get_var("graphics_shadows")

        if(this.kind==="worker"&&this.worker){
            this.worker.postMessage({type:"set_state",pause:false} as WorkerMessage)
        }

        enableContextMenuPrevent()
    }
    override on_unset(): void {
        HideElement(this.game_div)
        HideElement(this.app.renderer.canvas)
        if(this.kind==="worker"&&this.worker){
            this.worker.postMessage({type:"set_state",pause:true} as WorkerMessage)
        }
        disableContextMenuPrevent()
    }

    process_packets(){
        for(const p of this.packets_queue){
            const stream=(p as StreamSignalPacket).stream
            switch(p.Name){
                case "state":
                    this.gelo_decoder.decode(stream)
                    break
                case "gameover":
                    if(this.kind!=="replay")this.game_over.show((p as GameoverPacket).gameover)
                    break
                case "update":{
                    const [full]=stream.read_boolean_group()
                    if(full)this.ntps=stream.read_uint8()
                    this.objects.proccess_net(stream,true)
                    this.active_id=stream.read_id()
                    this.set_active(this.active_id?this.objects.get_object(this.active_id) as ActiveObject|undefined:undefined)
                    this.active?.decode_active?.(stream)
                    break
                }
            }
            if(stream)stream.index=0
        }
    }
    override update(dt: number): void {
        this.process_packets()
        this.app.events.emit("packet_processing",this.packets_queue,dt)
        this.packets_queue.length=0
        if(this.app.save.settings.get_var("game_interpolation")){
            this.global_interpolation=Numeric.get_interpolation_t(this.ntps,dt)
        }else{
            this.global_interpolation=undefined
        }
        super.update(dt,true,true)
        this.ui.update(dt)
    }
}