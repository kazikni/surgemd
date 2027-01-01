import { Client, ColorM, DefaultSignals, DynamicStream, GELOEncoder, RectCollider2D, SignalManager, Stream, v2, Vec2 } from "common/engine/core.ts";
import { GELONet, SimulatedScene, type SimObject } from "../main/base.ts";
import { Human } from "../instances/objects/human/human.ts";
import { InputActionType, InputPacket } from "common/scripts/net/input_packet.ts";
import { encode_loading_request, JoinData, type JoinPacket } from "common/scripts/net/main_packet.ts";
import { finish_action_signal, type GameOver, GameoverPacket } from "common/scripts/net/gameover_packet.ts";
import { type Game } from "../main/game.ts";
import { type ServerGELO, type ServerObject } from "../main/scene.ts";
import { type HumanAI } from "../instances/objects/human/ai/human_ai.ts";
import { type SI_PlayerInfo } from "../instances/gelo/player_info.ts";
import { type SI_Level } from "../instances/gelo/mode/level.ts";
import { character_selected_signal, cutscene_end_signal } from "common/scripts/net/level.ts";
import { human_events } from "../instances/objects/human/events.ts";
import { HumanDefinition, LoadoutPreset } from "common/scripts/definitions/utils.ts";

export const PlayerViewSize=v2(12,7)

export abstract class PlayerConn{
    human?:Human
    join?:JoinData

    group_color?:number

    gameover?:GameOver

    connected:boolean=true
    is_bot:boolean=false
    priority_mode:boolean=false
    spectating:boolean=false

    ping_delay:number=0

    ui_colors?:Record<string,number>
    ui_colors_dirty:boolean=false

    manager:PlayerManager
    constructor(manager:PlayerManager){
        this.manager=manager
    }
    get name():string{
        return this.join?.name??""
    }

    get color():number{
        return this.group_color??(this.human&&this.manager.scene.mode.get_color(this.human))??0xffcc00
    }

    set_human(human?:Human){
        if(this.human){
            this.manager.humans_conn.delete(this.human.id)
        }
        if(human)this.manager.humans_conn.set(human.id,this)
        this.human=human
        this.spectating=false
        this.gameover=undefined
    }
    bind_human(human:Human){
        const on=(event:string,callback:(...args:any[])=>void)=>{
            human.on(event,(...args:any[])=>{
                if(this.human===human&&this.connected)callback(...args)
            })
        }
        on(human_events.loadout_preset,(preset:LoadoutPreset)=>this.on_loadout_preset(preset))
        on(human_events.preset,(preset:HumanDefinition)=>this.on_preset(preset))
        on(human_events.gameover,(g:GameOver)=>{
            this.gameover=g
            this.on_gameover(g)
        })
        on(human_events.revive,()=>this.set_human(human))
    }
    protected on_loadout_preset(preset:LoadoutPreset){
        if(preset.colors===undefined)return
        this.ui_colors={}
        for(const [k,c] of Object.entries(preset.colors))this.ui_colors[k]=ColorM.hex2number(c)
        this.ui_colors_dirty=true
    }
    protected on_preset(preset:HumanDefinition){
        if(preset.group_color!==undefined)this.group_color=preset.group_color
        
    }
    protected on_gameover(_g:GameOver){}
    finish_action(){
        const g=this.gameover
        if(!g||!this.human)return
        this.gameover=undefined
    }

    on_tick(dt:number):void{
        if(this.ping_delay>0)this.ping_delay-=dt
    }
    on_net_update(){
        this.ui_colors_dirty=false
    }

    disconnect(){
        if(!this.connected)return
        this.connected=false
    }

    on_input(p:InputPacket){
        if(!this.human||this.human.dead||this.spectating)return
        const info=this.human.scene.gelo.name_id["player_info"] as SI_PlayerInfo|undefined
        for(let i=0;i<p.data.actions.length;i++){
            const a=p.data.actions[i]
            if(a.type===InputActionType.ping){
                const def=this.human.app.definitions.pings.getFromNumberSafe(a.ping)
                if(def&&def.allow_player&&this.ping_delay<=0){
                    info?.add_ping(def,this.color,a.position,this)
                    this.ping_delay=0.5
                }
                p.data.actions.splice(i,1)
                i--
            }
        }
        this.human.process_input(p.data)
    }

    on_encode_self(stream:Stream,full:boolean){
        if(!this.human)return
        const colors=(full||this.ui_colors_dirty)&&this.ui_colors!==undefined
        stream.write_boolean_group(full,this.human.actions.dirty,this.human.actions.current_action!==undefined,colors)
        stream.write_float32(this.human.zoom)

        stream.write_uint16(Math.round(this.human.health.value))
        stream.write_uint16(Math.round(this.human.health.max))

        stream.write_uint8(this.human.boost.def.id_number!)
        stream.write_uint16(Math.round(this.human.boost.value))
        stream.write_uint16(Math.round(this.human.boost.max))

        if(this.human.actions.dirty&&this.human.actions.current_action!==undefined)stream.write_float32(this.human.actions.current_delay)

        if(colors)stream.write_string_dict(this.ui_colors!,(c)=>stream.write_uint32(c))
        this.human.inventory.encode_self(stream,full)
    }
}

export class LocalPlayerConn extends PlayerConn{}

export class BotPlayerConn extends PlayerConn{
    override is_bot:boolean=true
    ai?:HumanAI

    finish_delay:number=2
    private finish_timer:number=0
    private ai_ticks:number=0
    private ai_dt:number=0

    constructor(manager:PlayerManager,ai?:HumanAI){
        super(manager)
        if(ai)this.set_ai(ai)
    }

    set_ai(ai?:HumanAI){
        if(this.ai===ai)return
        this.ai?.stop()
        this.stop_input()
        this.ai=ai
        ai?.start(this)
    }
    override set_human(human?:Human){
        super.set_human(human)
        if(human)this.ai?.set_human(human)
    }
    override on_tick(dt:number){
        super.on_tick(dt)
        if(this.gameover){
            this.finish_timer-=dt
            if(this.finish_timer<=0)this.finish_action()
        }
        const human=this.human
        if(!this.connected||!this.ai?.enabled||!human||human.dead||human.destroyed||human.controlled||this.spectating)return
        this.ai_dt+=dt
        if(++this.ai_ticks<this.ai.tick_interval)return
        const input=this.ai.input
        this.ai.AI(this.ai_dt)
        this.ai_ticks=0
        this.ai_dt=0
        this.on_input(new InputPacket({...input,movement:{...input.movement},actions:[...input.actions]}))
        this.ai.clear_actions()
    }
    protected override on_gameover(_g:GameOver){
        this.finish_timer=this.finish_delay
    }
    override disconnect(){
        super.disconnect()
        this.set_ai(undefined)
    }
    private stop_input(){
        const input=this.human?.input
        if(!input)return
        input.movement={dir:input.movement.dir,scale:0}
        input.use_weapon=false
        input.alt_use_weapon=false
        input.using_item_down=false
    }
}

export class NetPlayerConn extends PlayerConn{
    client:Client
    username:string=""

    view_objects:ServerObject[]=[]

    full:boolean=true
    last_position:Vec2=v2.zero()

    update:Stream

    constructor(manager:PlayerManager,client:Client){
        super(manager)
        this.manager=manager
        this.client=client
        this.update=new DynamicStream(128)
    }

    override set_human(human?: Human): void {
        super.set_human(human)
        this.full=true
    }
    protected override on_gameover(g:GameOver){
        if(this.client.opened)this.client.emit_packet(new GameoverPacket(g))
    }

    on_signal_message(signal:string,message:any){
        switch(signal){
            case finish_action_signal:{
                this.finish_action()
                break
            }
            case cutscene_end_signal:{
                (this.manager.scene.gelo.name_id["level"] as SI_Level|undefined)?.end_cutscene?.()
                break
            }
            case character_selected_signal:{
                (this.manager.scene.gelo.name_id["level"] as SI_Level|undefined)?.end_character_selection?.(message)
                break
            }
        }
    }

    net_update(geloc:GELOEncoder<ServerGELO>,general_stream?:Stream){
        if(!this.client.opened)return
        const scene=this.human?.scene

        this.update.clear()
        let id=this.manager.game.clients.start_emit_stream("state",this.update)
        if(this.full){
            geloc.encode(this.update,[
                {type:GELONet.General,full:this.full},
                {type:GELONet.Local,full:this.full,args:{player:this}},
            ])
        }else{
            geloc.encode(this.update,[
                {type:GELONet.Local,full:this.full,args:{player:this}},
            ])
        }
        this.manager.game.clients.finish_emit_stream(id,this.update)

        if(scene){
            id=this.manager.game.clients.start_emit_stream("update",this.update)
            this.update.write_boolean_group(this.full)
            if(this.full)this.update.write_uint8(this.manager.game.ntps)

            const center=this.human&&!this.human.destroyed?this.human.position:this.last_position
            this.last_position=v2.clone(center)
            const layer=this.human?.layer??scene.map.default_layer
            const size=v2.dscale(PlayerViewSize,this.human?.zoom??1)
            const objs:SimObject[]=[...Object.values(scene.global_objects),...scene.cells.collider_get_objects_layers(new RectCollider2D(v2.sub(center,size),v2.add(center,size)),[layer-1,layer,layer+1])]
            this.view_objects=scene.objects.encode_list_net(objs,this.view_objects,this.full,this.full,undefined,this.update).last
            this.update.write_id(this.human?.id??0)
            if(this.human){
                this.on_encode_self(this.update,this.full)
            }
            this.manager.game.clients.finish_emit_stream(id,this.update)
        }

        this.full=false

        if(general_stream)this.update.write_stream(general_stream)
        this.client.send_stream(this.update)

        this.on_net_update()
    }
}

export class PlayerManager{
    game:Game
    scene:SimulatedScene

    humans_conn=new Map<number,PlayerConn>()
    conns=new Map<number,NetPlayerConn>()

    bots:BotPlayerConn[]=[]

    start_stream?:Stream
    general_stream?:Stream
    private _geloc?:GELOEncoder<ServerGELO>

    signals:SignalManager=new SignalManager()

    constructor(game:Game){
        this.game=game
        this.scene=game.sim
    }
    get geloc():GELOEncoder<ServerGELO>{
        return this._geloc??=new GELOEncoder(this.scene.gelo)
            .define_group(GELONet.Start,{cache:true})
            .define_group(GELONet.General,{cache:true})
            .define_group(GELONet.Local,{filter:(g,args:{player:NetPlayerConn})=>(g as ServerGELO&{visible_to?:(player:NetPlayerConn)=>boolean}).visible_to?.(args.player)??true})
    }

    get all():PlayerConn[]{
        return [...this.conns.values(),...this.bots]
    }
    get count():number{
        return this.conns.size+this.bots.length
    }
    get living():Human[]{
        return this.all.filter((c)=>!c.spectating&&c.human&&!c.human.dead&&!c.human.destroyed).map((c)=>c.human!)
    }
    of(human:Human):PlayerConn|undefined{
        return this.all.find((c)=>!c.spectating&&c.human===human)
    }

    tick(dt:number){
        for(const conn of this.conns.values()){
            conn.on_tick(dt)
        }
        for(const bot of this.bots){
            bot.on_tick(dt)
        }
    }

    add_bot(ai?:HumanAI):BotPlayerConn{
        const bot=new BotPlayerConn(this,ai)
        this.bots.push(bot)
        return bot
    }
    join(conn:PlayerConn,data:JoinData):Human|undefined{
        if(conn.human&&!conn.human.dead)return undefined
        const mode=this.scene.mode
        const human=mode.make_human(data)
        if(!human)return undefined
        conn.join=data
        conn.set_human(human)
        conn.bind_human(human)
        mode.join(human)
        return human
    }
    disconnect(conn:PlayerConn){
        if(!conn.connected)return
        conn.disconnect()
        if(conn instanceof BotPlayerConn){
            const idx=this.bots.indexOf(conn)
            if(idx!==-1)this.bots.splice(idx,1)
        }else if(conn instanceof NetPlayerConn)this.conns.delete(conn.client.ID)
        if(conn.human&&!conn.spectating)this.scene.mode.leave(conn.human)
    }
    connect(client:Client,username:string){
        const game=this.game
        if(!game.initialized||!game.running||!this.scene.mode.can_connect()||this.conns.has(client.ID)){
            client.disconnect()
            return
        }
        const conn=new NetPlayerConn(this,client)
        conn.username=username

        client.on("join",async(p:JoinPacket)=>{
            this.conns.set(client.ID,conn)
            try{
                if(conn.human&&!conn.human.dead)return
                conn.full=true
                await this.signals.emit_await("join",conn)
                if(!conn.connected)return
                const h=this.join(conn,p.data)
                if(!h){
                    client.disconnect()
                    return
                }
                console.log(`[GAME-${game.id}] ${h.name} Joined`)
            }catch{
                client.disconnect()
                return
            }
        })
        client.on("input",(p:InputPacket)=>{
            try{
                conn.on_input(p)
            }catch{}
        })
        client.on("signal_message",(signal:string,msg:any)=>conn.on_signal_message(signal,msg))
        client.on(DefaultSignals.DISCONNECT,()=>{
            if(conn.human)console.log(`[GAME-${game.id}] ${conn.human.name} Disconnected`)
            this.disconnect(conn)
        })

        if(!this.start_stream||this.start_stream.length===0)this.start_encode()
        if(this.start_stream)client.send_stream(this.start_stream)
    }
    start_encode(){
        if(this.start_stream)this.start_stream.clear()
        else this.start_stream=new DynamicStream(512)

        let id=this.game.clients.start_emit_stream("loading",this.start_stream)
        encode_loading_request(this.scene.loading_request,this.game.definitions,this.start_stream)
        this.game.clients.finish_emit_stream(id,this.start_stream)

        id=this.game.clients.start_emit_stream("state",this.start_stream)
        this.geloc.encode(this.start_stream,[{type:GELONet.Start,full:true}])
        this.game.clients.finish_emit_stream(id,this.start_stream)
    }
    general_encode(full=false){
        if(this.general_stream)this.general_stream.clear()
        else this.general_stream=new DynamicStream(512)
        const id=this.game.clients.start_emit_stream("state",this.general_stream)
        this.geloc.encode(this.general_stream,[{type:GELONet.Start,full},{type:GELONet.General,full}])
        this.game.clients.finish_emit_stream(id,this.general_stream)
    }
    net_update(){
        this.general_encode()
        for(const conn of this.conns.values())conn.net_update(this.geloc,this.general_stream)
        this.geloc.net_update()
    }

    clear(){
        this.conns.clear()
        this.bots.length=0
    }
}
