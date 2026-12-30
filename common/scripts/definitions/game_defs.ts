// deno-lint-ignore-file ban-types
import { Definitions, DefinitionsMerge, mergeDeep, type Stream } from "../../engine/core.ts";
import { DefaultDefinitions } from "./default.ts";
import { AccessoryDef } from "./items/accessorys.ts";
import { AmmoDef } from "./items/ammo.ts";
import { BackpackDef } from "./items/backpacks.ts";
import { ConsumibleDef } from "./items/consumibles.ts";
import { HelmetDef, VestDef } from "./items/equipaments.ts";
import { GrenadeDef } from "./items/grenades.ts";
import { GunDef } from "./items/guns.ts";
import { MeleeDef } from "./items/melees.ts";
import { ScopeDef } from "./items/scopes.ts";
import { BadgeDef } from "./loadout/badges.ts";
import { EmoteDef } from "./loadout/emotes.ts";
import { PingDef } from "./loadout/pings.ts";
import { LoadoutItemDef } from "./loadout/skins.ts";
import { WrappingDef } from "./loadout/wrapping.ts";
import { BuildingDef, BuildingDefBlocked } from "./objects/buildings_base.ts";
import { CreatureDef } from "./objects/creatures.ts";
import { DecalDef } from "./objects/decals.ts";
import { ExplosionDef} from "./objects/explosions.ts";
import { ComponentDef, InstanceDef } from "./main/instances.ts";
import { ObstacleDef, ObstacleDefBlocked } from "./objects/obstacles.ts";
import { SyncedParticleDef } from "./objects/synced_particles.ts";
import { VehicleDef} from "./objects/vehicles.ts";
import { BoostDef } from "./player/boosts.ts";
import { EffectDef } from "./player/effects.ts";
import { GameItemType, GameObjectDefinitionType } from "./utils.ts";

export type GameItem=GunDef|MeleeDef|GrenadeDef|AmmoDef|ConsumibleDef|VestDef|HelmetDef|BackpackDef|AccessoryDef|ScopeDef
export type GameObjectDef=GameItem|EmoteDef|BadgeDef|ObstacleDef|ExplosionDef|BuildingDef|VehicleDef|VehicleDef|CreatureDef|SyncedParticleDef|LoadoutItemDef|PingDef
export type WeaponDef=MeleeDef|GunDef|GrenadeDef
export type DamageSourceDef=WeaponDef|ObstacleDef

export const DefinitionMainCategoryList:DefinitionMainCategoryType[]=["components","instances"]
export type DefinitionMainCategoryType="components"|"instances"

export const DefinitionItemCategoryList:DefinitionItemCategoryType[]=["ammos","backpacks","helmets","vests","accessorys","consumibles","grenades","guns","melees","scopes"]
export type DefinitionItemCategoryType="ammos"|"backpacks"|"helmets"|"vests"|"accessorys"|"consumibles"|"grenades"|"guns"|"melees"|"scopes"

export const DefinitionLoadoutCategoryList:DefinitionLoadoutCategoryType[]=["loadout","badges","emotes","wrapping","pings"]
export type DefinitionLoadoutCategoryType="loadout"|"badges"|"emotes"|"wrapping"|"pings"

export const DefinitionObjectsCategoryList:DefinitionObjectsCategoryType[]=["buildings","creatures","decals","explosions","obstacles","vehicles","synced_particles"]
export type DefinitionObjectsCategoryType="buildings"|"creatures"|"decals"|"explosions"|"obstacles"|"vehicles"|"synced_particles"

export const DefinitionOthersCategoryList:DefinitionOthersCategoryType[]=["boosts","effects"]
export type DefinitionOthersCategoryType="boosts"|"effects"

export interface GameADefinitions{
    main?:{
        components?:ComponentDef[]
        instances?:InstanceDef[]
    }
    items?:{
        ammos?:AmmoDef[]
        backpacks?:BackpackDef[]
        helmets?:HelmetDef[]
        vests?:VestDef[]
        accessorys?:AccessoryDef[]
        consumibles?:ConsumibleDef[]
        grenades?:GrenadeDef[]
        guns?:GunDef[]
        melees?:MeleeDef[]
        scopes?:ScopeDef[]
    }
    loadout?:{
        loadout?:LoadoutItemDef[]
        badges?:BadgeDef[]
        emotes?:EmoteDef[]
        wrapping?:WrappingDef[]
        pings?:PingDef[]
    }
    objects?:{
        buildings?:BuildingDef[]
        creatures?:CreatureDef[]
        decals?:DecalDef[]
        explosions?:ExplosionDef[]
        obstacles?:ObstacleDef[]
        vehicles?:VehicleDef[]
        synced_particles?:SyncedParticleDef[]
    }
    others?:{
        boosts?:BoostDef[]
        effects?:EffectDef[]
    }
}
function clean_definition(value:any,blocked?:Set<string>):any{
    if(Array.isArray(value))return value.map((v)=>clean_definition(v))
    if(value===null||typeof value!=="object"||Object.getPrototypeOf(value)!==Object.prototype)return value
    const ret:Record<string,any>={}
    for(const k in value){
        const v=value[k]
        if(v===undefined||typeof v==="function"||blocked?.has(k))continue
        ret[k]=clean_definition(v)
    }
    return ret
}
export function join_gameadefinitions(target:GameADefinitions,...defs:GameADefinitions[]):GameADefinitions{
    const ret=target as Record<string,Record<string,any[]>>
    for(const def of defs as Record<string,Record<string,any[]>>[]){
        for(const group in def){
            ret[group]??={}
            for(const category in def[group]){
                ret[group][category]=[...(ret[group][category]??[]),...def[group][category]]
            }
        }
    }
    return target
}
export class GameDefinition{
    stream_blocks:Record<string,Set<string>>={
        "buildings":BuildingDefBlocked,
        "obstacles":ObstacleDefBlocked,
    }

    //Items
    ammos=new Definitions<AmmoDef,{}>((i)=>{
        i.def_type=GameObjectDefinitionType.item
        i.item_type=GameItemType.ammo
        return i
    })
    backpacks=new Definitions<BackpackDef,{}>((i)=>{
        i.def_type=GameObjectDefinitionType.item
        i.item_type=GameItemType.backpack
        return i
    })
    vests=new Definitions<VestDef,{}>((i)=>{
        i.def_type=GameObjectDefinitionType.item
        i.item_type=GameItemType.vest
        return i
    })
    helmets=new Definitions<HelmetDef,{}>((i)=>{
        i.def_type=GameObjectDefinitionType.item
        i.item_type=GameItemType.helmet
        return i
    })
    accessorys=new Definitions<AccessoryDef,{}>((i)=>{
        i.def_type=GameObjectDefinitionType.item
        i.item_type=GameItemType.accessory
        return i
    })
    consumibles=new Definitions<ConsumibleDef,{}>((i)=>{
        i.def_type=GameObjectDefinitionType.item
        i.item_type=GameItemType.consumible
        return i
    })
    grenades=new Definitions<GrenadeDef,{}>((i)=>{
        i.def_type=GameObjectDefinitionType.item
        i.item_type=GameItemType.grenade
        return i
    })
    guns=new Definitions<GunDef,{}>((i)=>{
        i.def_type=GameObjectDefinitionType.item
        i.item_type=GameItemType.gun
        if(i.dual&&!i.dual_from){
            const dd=mergeDeep({},i,i.dual,{dual_from:i.id_string}) as GunDef
            dd.id_string=dd.id_string+"_dual"
            this.guns.insert(dd)
        }
        return i
    })
    melees=new Definitions<MeleeDef,{}>((i)=>{
        i.def_type=GameObjectDefinitionType.item
        i.item_type=GameItemType.melee
        return i
    })
    scopes=new Definitions<ScopeDef,{}>((i)=>{
        i.def_type=GameObjectDefinitionType.item
        i.item_type=GameItemType.scope
        return i
    })

    // Loadout
    loadout=new Definitions<LoadoutItemDef,{}>()
    badges=new Definitions<BadgeDef,{}>((b)=>{
        b.def_type=GameObjectDefinitionType.badge
        return {
            ...b,
            id_string:b.id_string+"_badge"
        }
    })
    emotes=new Definitions<EmoteDef,{}>((e)=>{
        e.def_type=GameObjectDefinitionType.emote
        return {
            ...e,
            id_string:e.id_string
        }
    })
    wrapping=new Definitions<WrappingDef,{}>()
    pings=new Definitions<PingDef,{}>((e)=>{
        return {
            ...e,
            def_type:GameObjectDefinitionType.ping,
            id_string:"ping_"+e.id_string,
        }
    })

    components=new Definitions<ComponentDef,{}>()
    instances=new Definitions<InstanceDef,{}>()

    // Objects
    buildings=new Definitions<BuildingDef,{}>()
    creatures=new Definitions<CreatureDef,{}>()
    decals=new Definitions<DecalDef,{}>()
    explosions=new Definitions<ExplosionDef,{}>()
    obstacles=new Definitions<ObstacleDef,{}>((o)=>{
        o.def_type=GameObjectDefinitionType.obstacle
        return o
    })
    vehicles=new Definitions<VehicleDef,{}>()
    synced_particles=new Definitions<SyncedParticleDef,{}>()

    // Others
    boosts=new Definitions<BoostDef,{}>()
    effects=new Definitions<EffectDef,{}>()

    game_items=new DefinitionsMerge<GameItem>()
    game_objects=new DefinitionsMerge<GameObjectDef>()
    valueString: any;

    default_definitions=DefaultDefinitions

    constructor(){
        this.game_objects.name="game_objects"
        this.game_items.name="game_items"

        this.ammos.parents=[this.game_objects,this.game_items]
        this.backpacks.parents=[this.game_objects,this.game_items]
        this.vests.parents=[this.game_objects,this.game_items]
        this.helmets.parents=[this.game_objects,this.game_items]
        this.accessorys.parents=[this.game_objects,this.game_items]
        this.consumibles.parents=[this.game_objects,this.game_items]
        this.grenades.parents=[this.game_objects,this.game_items]
        this.guns.parents=[this.game_objects,this.game_items]
        this.melees.parents=[this.game_objects,this.game_items]
        this.scopes.parents=[this.game_objects,this.game_items]

        this.badges.parents=[this.game_objects]
        this.emotes.parents=[this.game_objects]
        this.wrapping.parents=[this.game_objects]
        this.pings.parents=[this.game_objects]

        this.buildings.parents=[this.game_objects]
        this.creatures.parents=[this.game_objects]
        this.decals.parents=[this.game_objects]
        this.explosions.parents=[this.game_objects]
        this.obstacles.parents=[this.game_objects]
        this.vehicles.parents=[this.game_objects]
        this.synced_particles.parents=[this.game_objects]
    }

    encode_gameadefinitons(def:GameADefinitions,stream:Stream){
        const ret:Record<string,Record<string,any[]>>={}
        for(const [group,categories] of Object.entries(def as Record<string,Record<string,any[]>>)){
            ret[group]={}
            for(const category in categories){
                if(category==="components")continue
                ret[group][category]=categories[category].map((d)=>clean_definition(d,this.stream_blocks[category]))
            }
        }
        stream.write_any(ret,2,2)
    }
    decode_gameadefinitions(stream:Stream):GameADefinitions{
        return stream.read_any(2,2) as GameADefinitions
    }

    clear(){
        for(const c of [...DefinitionMainCategoryList,...DefinitionItemCategoryList,...DefinitionLoadoutCategoryList,...DefinitionObjectsCategoryList,...DefinitionOthersCategoryList]){
            this[c].clear()
        }
        this.game_items.clear()
        this.game_objects.clear()
    }
    reset(){
        this.clear()
        this.add_definitions(this.default_definitions)
    }
    add_definitions(mm:GameADefinitions){
        for(const c in mm.main){
            for(const def of mm.main[c as DefinitionMainCategoryType]??[]){
                this[c as DefinitionMainCategoryType].insert(def as any)
            }
        }
        for(const c in mm.items){
            for(const def of mm.items[c as DefinitionItemCategoryType]??[]){
                this[c as DefinitionItemCategoryType].insert(def as any)
            }
        }
        for(const c in mm.loadout){
            for(const def of mm.loadout[c as DefinitionLoadoutCategoryType]??[]){
                this[c as DefinitionLoadoutCategoryType].insert(def as any)
            }
        }
        for(const c in mm.objects){
            for(const def of mm.objects[c as DefinitionObjectsCategoryType]??[]){
                this[c as DefinitionObjectsCategoryType].insert(def as any)
            }
        }
        for(const c in mm.others){
            for(const def of mm.others[c as DefinitionOthersCategoryType]??[]){
                this[c as DefinitionOthersCategoryType].insert(def as any)
            }
        }
    }
}