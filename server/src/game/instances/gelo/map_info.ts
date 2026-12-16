import { gel_events, Stream, v2, type Vec2 } from "common/engine/core.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { PingDef, type MapZone } from "common/scripts/definitions/loadout/pings.ts";
import { GELONet, type SimulatedGELO } from "../../main/base.ts";
import { type PlayerConn } from "../../players/conn.ts";

export interface MapInfoZone{
    zone:MapZone
    filter?:(player:PlayerConn)=>boolean
}

export interface PingInstance{
    def:PingDef
    position:Vec2
    color:number
    id:number
}
export type SI_MapInfo=SimulatedGELO&{
    pings:PingInstance[]

    zones:MapInfoZone[]
    zones_dirty:boolean

    ping_visible(ping:PingInstance,player:PlayerConn):boolean
    zone_visible(zone:MapInfoZone,player:PlayerConn):boolean

    add_ping(def:PingDef,color:number,position:Vec2,owner?:PlayerConn):void
    add_zone(zone:MapZone,filter?:(player:PlayerConn)=>boolean):void
    remove_zone(id:number):void
}

export const si_map_info:ComponentDef<SI_MapInfo>={
    id_string:"si_map_info",
    events:{
        [gel_events.bind](){
            this.net_type=GELONet.Local
            this.pings=[]
            this.zones=[]
            this.zones_dirty=false
        },
        [gel_events.net_update](){
            this.pings.length=0
            this.zones_dirty=false
        },
        [gel_events.net_encode](stream:Stream,full:boolean,args?:{player:PlayerConn}){
            const player=args?.player
            const pings=player?this.pings.filter((p)=>this.ping_visible(p,player)):[]
            const zones=full||this.zones_dirty
            stream.write_boolean_group(pings.length>0,zones)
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
        },
    },
    methods:{
        ping_visible(ping:PingInstance,player:PlayerConn){
            return ping.id===0||ping.id===player.id
        },
        zone_visible(zone:MapInfoZone,player:PlayerConn){
            return zone.filter?.(player)??true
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
