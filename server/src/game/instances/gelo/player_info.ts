import { gel_events, Stream, v2, type Vec2 } from "common/engine/core.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { PingDef, type MapZone } from "common/scripts/definitions/loadout/pings.ts";
import { GELONet, type SimulatedGELO } from "../../main/base.ts";
import { type PlayerConn } from "../../players/conn.ts";

export interface PlayerInfoZone{
    zone:MapZone
    filter?:(player:PlayerConn)=>boolean
}

export interface PingInstance{
    def:PingDef
    position:Vec2
    color:number
    id:number
}

export interface VisiblePlayer{
    id:number

    position:Vec2

    icon?:number
    icon_scale?:number
    color:number

    dead:boolean
    knocked:boolean
}

export type SI_PlayerInfo=SimulatedGELO&{
    pings:PingInstance[]

    zones:PlayerInfoZone[]
    zones_dirty:boolean

    visible_player_addition:Map<number,VisiblePlayer[]>

    ping_visible(ping:PingInstance,player:PlayerConn):boolean
    zone_visible(zone:PlayerInfoZone,player:PlayerConn):boolean
    
    get_visible_players(player:PlayerConn):VisiblePlayer[]

    add_ping(def:PingDef,color:number,position:Vec2,owner?:PlayerConn):void
    add_zone(zone:MapZone,filter?:(player:PlayerConn)=>boolean):void
    remove_zone(id:number):void
}

export const si_player_info:ComponentDef<SI_PlayerInfo>={
    id_string:"si_player_info",
    events:{
        [gel_events.bind](){
            this.net_type=GELONet.Local
            this.pings=[]
            this.zones=[]
            this.visible_player_addition=new Map()
            this.zones_dirty=false
        },
        [gel_events.tick](){
            this.net_dirty=true
        },
        [gel_events.net_update](){
            this.pings.length=0
            this.zones_dirty=false
            this.visible_player_addition.clear()
        },
        [gel_events.net_encode](stream:Stream,full:boolean,args?:{player:PlayerConn}){
            const player=args?.player
            const pings=player?this.pings.filter((p)=>this.ping_visible(p,player)):[]
            const zones=full||this.zones_dirty
            const players=player?this.get_visible_players(player):[]
            stream.write_boolean_group(pings.length>0,zones,players.length>0)
            if(pings.length>0){
                stream.write_array(pings,(p)=>{
                    stream.write_uint16(p.def.id_number!)
                    .write_pos2(p.position)
                    .write_uint32(p.color)
                    .write_id(p.id)
                })
            }
            if(zones){
                stream.write_array(player?this.zones.filter((z)=>this.zone_visible(z,player)):[],(e)=>{
                    const z=e.zone
                    stream.write_boolean_group(z.icon!==undefined)
                    stream.write_id(z.id)
                    .write_pos2(z.position)
                    .write_float32(z.radius)
                    .write_uint32(z.color)
                    if(z.icon!==undefined)stream.write_string(z.icon)
                })
            }
            if(players.length>0){
                stream.write_array(players,(v)=>{
                    stream.write_boolean_group(v.dead,v.knocked,v.icon!==undefined,v.icon_scale!==undefined)
                    stream.write_id(v.id)
                    .write_pos2(v.position)
                    .write_uint32(v.color)
                    if(v.icon!==undefined)stream.write_uint8(v.icon)
                    if(v.icon_scale!==undefined)stream.write_float32(v.icon_scale)
                },2)
            }
        },
    },
    methods:{
        ping_visible(ping:PingInstance,player:PlayerConn){
            return ping.id===0||ping.id===player.id
        },
        zone_visible(zone:PlayerInfoZone,player:PlayerConn){
            return zone.filter?.(player)??true
        },
        get_visible_players(player:PlayerConn):VisiblePlayer[]{
            const list:VisiblePlayer[]=[]
            if(player.human){
                list.push({
                    id:player.id,
                    position:player.human.position,
                    color:0xffff00,
                    dead:player.human.dead,
                    knocked:player.human.knocked,
                })
                list.push(...this.scene.mode.get_visible_players(player.player!))
            }
            list.push(...(this.visible_player_addition.get(player.id)??[]))
            return list
        },

        add_ping(def:PingDef,color:number,position:Vec2,owner?:PlayerConn){
            const ping={
                def,
                position:v2.clone(position),
                id:owner?.id??0,
                color:color
            }
            if(owner){
                for(let i=0;i<this.pings.length;i++){
                    if(this.pings[i].id===owner.id){
                        this.pings.splice(i,1)
                        break
                    }
                }
            }
            this.pings.push(ping)
            this.net_dirty=true
        },
        add_zone(zone:MapZone,filter?:(player:PlayerConn)=>boolean){
            this.remove_zone(zone.id)
            this.zones.push({zone,filter})
            this.zones_dirty=true
            this.net_dirty=true
        },
        remove_zone(id:number){
            const i=this.zones.findIndex((z)=>z.zone.id===id)
            if(i===-1)return
            this.zones.splice(i,1)
            this.zones_dirty=true
            this.net_dirty=true
        },
    }
}
