import { type DamageParams } from "../objects/projectile/projectile.ts";
import { type JoinData } from "common/scripts/net/main_packet.ts";
import { type ModeManager } from "../modes/mode_manager.ts";
import { type Human } from "../objects/human/human.ts";
import { Stream } from "common/engine/core.ts";

export abstract class PlayerConn{
    private static _next_id=1

    id:number
    mode?:ModeManager<any,any>
    human?:Human
    join?:JoinData

    connected:boolean=true
    is_bot:boolean=false
    spectating:boolean=false

    constructor(id?:number){
        this.id=id??PlayerConn._next_id++
    }

    get name():string{
        return this.join?.name??""
    }

    set_human(human?:Human){
        this.human=human
        this.spectating=false
    }
    spectate(human?:Human){
        this.human=human
        this.spectating=true
    }

    on_human_knocked(_params:DamageParams):void{}
    on_human_die(_params:DamageParams):void{}
    on_game_start():void{}
    on_game_finish(_win:boolean):void{}

    tick(_dt:number):void{}

    disconnect(){
        if(!this.connected)return
        this.connected=false
        this.mode?.disconnect(this)
    }

    on_encode_self(stream:Stream,full:boolean){
        if(!this.human)return
        const colors=(full||this.human.ui_colors_dirty)&&this.human.ui_colors!==undefined
        stream.write_boolean_group(full,this.human.actions.dirty,this.human.actions.current_action!==undefined,colors)
        stream.write_float32(this.human.zoom)

        stream.write_uint16(Math.round(this.human.health.value))
        stream.write_uint16(Math.round(this.human.health.max))

        stream.write_uint8(this.human.boost.def.id_number!)
        stream.write_uint16(Math.round(this.human.boost.value))
        stream.write_uint16(Math.round(this.human.boost.max))

        if(this.human.actions.dirty&&this.human.actions.current_action!==undefined)stream.write_float32(this.human.actions.current_delay)

        if(colors)stream.write_string_dict(this.human.ui_colors!,(c)=>stream.write_uint32(c))
        this.human.inventory.encode_self(stream,full)
    }
}

export type LocalPlayerConnCallbacks={
    on_die?:(params:DamageParams)=>void
    on_finish?:(win:boolean)=>void
}
export class LocalPlayerConn extends PlayerConn{
    callbacks:LocalPlayerConnCallbacks
    constructor(callbacks:LocalPlayerConnCallbacks={},id?:number){
        super(id)
        this.callbacks=callbacks
    }
    override on_human_die(params: DamageParams): void {
        this.callbacks.on_die?.(params)
    }
    override on_game_finish(win: boolean): void {
        this.callbacks.on_finish?.(win)
    }
}