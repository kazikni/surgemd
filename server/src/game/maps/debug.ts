import { RectCollider2D, v2 } from "common/engine/core.ts";
import { HumanAnimationType, Layers, type LootData, object_instance_type } from "common/scripts/others/constants.ts";
import { type Obstacle } from "../instances/objects/static_body/obstacle.ts";
import { FloorType, River, RiverDef } from "common/scripts/others/terrain.ts";
import { BRMapDef } from "./base.ts";
import { type SI_GameMap } from "../instances/gelo/map.ts";
import { NormalBiome, NormalMap } from "./normal.ts";
import { DefaultHumanLoadout } from "../players/players.ts";
import { type Human } from "../instances/objects/human/human.ts";
import { type BoostDef } from "common/scripts/definitions/player/boosts.ts";
import { human_events } from "../instances/objects/human/events.ts";
import { type DamageParams } from "../instances/objects/projectile/projectile.ts";

export const DebugMap:BRMapDef={
    biome:NormalBiome,
    loot_tables:NormalMap.loot_tables,
    ambient:{
        rain:{
            enabled:true,
            rain_chance:1,
        }
    },
    size:v2(550,550),
    generation:{
        base:FloorType.Water,
        islands:[{
            terrain:{
                radius:230,
                passes:3,
                points:5,
                variation:50,
                floors:[
                    {
                        padding:0,
                        type:FloorType.Sand,
                        spacing:3,
                        variation:3,
                    },
                    {
                        padding:10,
                        type:FloorType.Grass,
                        spacing:3,
                        variation:3,
                    }
                ]
            },
        }],
        callback(map) {
            const scene=map.scene
            const defs=scene.app.definitions
            const center=v2.dscale(map.size,2)
            let x=center.x
            let y=center.y
            let i=0
            const next=(cols:number,step:number,dy:number)=>{
                i++
                if(i>=cols){
                    i=0
                    x=center.x
                    y+=dy
                }else{
                    x+=step
                }
            }
            const add_loot=(data:LootData)=>{
                scene.add_object(scene.make_object(object_instance_type.loot),Layers.Normal,undefined,{data,position:v2(x,y)})
                next(10,2,2)
            }
            for(const item of Object.values(defs.game_items.valueNumber)){
                add_loot({item,count:Infinity})
                const skins=(item as {skins?:unknown[]}).skins
                if(skins){
                    for(let skin=0;skin<skins.length;skin++)add_loot({item,count:Infinity,skin})
                }
            }

            for(let i=FloorType.Void;i<FloorType.Metal;i++){
                const position=v2(center.x+(i*10),y+5)
                const size=v2(10,20)
                map.terrain.add_floor({hb:new RectCollider2D(position,v2.add(position,size)),type:(i as FloorType)+1,layer:map.default_layer,smooth:false,visible:true})
            }
            y+=25

            const river_def:RiverDef={width:5}
            map.add_river(new River(River.apply_width_simple([
                v2(center.x,y+7),v2(center.x+30,y+7),v2(center.x+30,y+25),v2(center.x,y+25),
            ],river_def),river_def))
            x=center.x
            y=center.y-10

            i=0
            for(const def of Object.values(defs.obstacles.valueNumber)){
                const o=scene.add_object(scene.make_object(object_instance_type.obstacle),Layers.Normal,undefined,{def}) as Obstacle
                o.init(0)
                o.set_position(v2(x,y))
                next(25,5,-5)
            }
            const respawn_time=5
            for(let i=0;i<5;i++){
                const position=v2(center.x+6-i*3,center.y-5)
                const h=map.scene.add_object(map.scene.make_object(object_instance_type.human),map.default_layer,undefined,{
                    name:"Test Man-"+i,
                    loadout:DefaultHumanLoadout,
                    position
                }) as Human
                let gift:LootData[]=[]
                h.drop_on_death_enabled=false
                let boost_v:number=0
                let boost_def:BoostDef=map.scene.app.definitions.boosts.getFromString("adrenaline")
                h.on(human_events.die,(params:DamageParams,health_damage:number)=>{
                    const loots=h.inventory.drop_all()
                    for(let j=0;j<gift.length;j++){
                        h.inventory.give_loot(gift[j],false)
                    }
                    h.animations.push({type:HumanAnimationType.Emote,id:map.scene.app.definitions.game_objects.keysString["skull"]})
                    h.position=position
                    map.scene.app.clock.add_timeout(()=>{
                        h.revive()
                        for(const l of loots){
                            l.destroy()
                        }
                    },respawn_time)
                    h.boost.def=boost_def
                    h.boost.value=boost_v
                })
                switch(i){
                    case 1:{
                        h.self_revive=true
                        h.on(human_events.knocked,()=>{
                            h.animations.push({type:HumanAnimationType.Emote,id:map.scene.app.definitions.game_objects.keysString["heart"]})
                        })
                        break
                    }
                    case 2:{
                        gift.push(
                            {count:1,item:map.scene.app.definitions.game_items.valueString["civil_vest"]},
                            {count:1,item:map.scene.app.definitions.game_items.valueString["bike_helmet"]},
                            {count:1,item:map.scene.app.definitions.game_items.valueString["basic_pack"]},
                        )
                        boost_v=100
                        boost_def=map.scene.app.definitions.boosts.getFromString("adrenaline")
                        break
                    }
                    case 3:{
                        gift.push(
                            {count:1,item:map.scene.app.definitions.game_items.valueString["military_vest"]},
                            {count:1,item:map.scene.app.definitions.game_items.valueString["military_helmet"]},
                            {count:1,item:map.scene.app.definitions.game_items.valueString["military_pack"]},
                        )
                        boost_v=100
                        boost_def=map.scene.app.definitions.boosts.getFromString("shield")
                        break
                    }
                    case 4:{
                        gift.push(
                            {count:1,item:map.scene.app.definitions.game_items.valueString["tactical_vest"]},
                            {count:1,item:map.scene.app.definitions.game_items.valueString["tactical_helmet"]},
                            {count:1,item:map.scene.app.definitions.game_items.valueString["tactical_pack"]},
                        )
                        boost_v=100
                        boost_def=map.scene.app.definitions.boosts.getFromString("green_bless")
                        break
                    }
                }
                if(i!==0){
                    gift.push(
                        {count:80,item:map.scene.app.definitions.game_items.valueString["p76"]},
                        {count:480,item:map.scene.app.definitions.game_items.valueString["l19"]},
                        {count:600,item:map.scene.app.definitions.game_items.valueString["l15"]},
                        {count:320,item:map.scene.app.definitions.game_items.valueString["c51"]},
                        {count:320,item:map.scene.app.definitions.game_items.valueString["c45"]},
                        {count:320,item:map.scene.app.definitions.game_items.valueString["c22"]},

                        {count:1,item:map.scene.app.definitions.game_items.valueString["medikit"]},
                        {count:1,item:map.scene.app.definitions.game_items.valueString["bandage"]},
                        {count:1,item:map.scene.app.definitions.game_items.valueString["yellow_soda"]},
                        {count:1,item:map.scene.app.definitions.game_items.valueString["yellow_pills"]},
                        {count:1,item:map.scene.app.definitions.game_items.valueString["blue_soda"]},
                        {count:1,item:map.scene.app.definitions.game_items.valueString["blue_pills"]},
                        {count:1,item:map.scene.app.definitions.game_items.valueString["red_beer"]},
                        {count:1,item:map.scene.app.definitions.game_items.valueString["red_pills"]},

                        {count:1,item:map.scene.app.definitions.game_items.valueString["m870"]},
                        {count:1,item:map.scene.app.definitions.game_items.valueString["ak47"]},

                        {count:1,item:map.scene.app.definitions.game_items.valueString["scope_2"]},
                        {count:1,item:map.scene.app.definitions.game_items.valueString["scope_3"]},
                        {count:1,item:map.scene.app.definitions.game_items.valueString["scope_4"]},
                    )
                    h.boost.def=boost_def
                    h.boost.value=boost_v
                }
                for(let j=0;j<gift.length;j++){
                    h.inventory.give_loot(gift[j],false)
                }
            }
        },
    },
}

export const SingleBuildMap:BRMapDef={
    biome:NormalBiome,
    loot_tables:NormalMap.loot_tables,
    size:v2(150,100),
    generation:{
        base:FloorType.Water,
        islands:[{
            terrain:{
                radius:50,
                passes:1,
                points:5,
                variation:1,
                floors:[
                    {
                        padding:0,
                        type:FloorType.Sand,
                        spacing:1,
                        variation:1,
                    },
                    {
                        padding:10,
                        type:FloorType.Grass,
                        spacing:1,
                        variation:1,
                    }
                ]
            },
        }],
        callback(map:SI_GameMap) {
            const center=v2.dscale(map.size,2)
            const def=map.scene.app.definitions.buildings.getFromString("bunker_2")
            const o=map.scene.add_object(map.scene.make_object(object_instance_type.building),map.default_layer,undefined,{def,side:0})
            o.generate(center)

            /*let pos=v2.dscale(map.size,2)
            for(let i=0;i<5;i++){
                v2m.add(pos,pos,v2(5,0))
                const b=map.game.map.add_building(def,Layers.Normal-i-1)
                b.generate(pos,0)
            }
            pos=v2.dscale(map.size,2)
            for(let i=0;i<5;i++){
                v2m.sub(pos,pos,v2(5,0))
                const b=map.game.map.add_building(def,Layers.Normal+i+1)
                b.generate(pos,2)
            }*/
        },
    },
}