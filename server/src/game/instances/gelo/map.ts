import { CircleCollider2D, Collider2D, gel_events, Orientation, Polygon2D, PolygonCollider2D, random, Rect, RectCollider2D, SeededRandom, Stream, v2, v2m, Vec2 } from "common/engine/core.ts";
import { MapDef, MapObjectFixedGeneration, MapObjectGeneration, MapStructureDef } from "../../maps/base.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { ObstacleDef } from "common/scripts/definitions/objects/obstacles.ts";
import { Layers, MinimapObject, MinimapObjectType, object_instance_type,  ObjectType,  Spawn, SpawnMode, SpawnModeType } from "common/scripts/others/constants.ts";
import { Floors, FloorType, generate_terrain_shape, type MapBiomeDef, River, TerrainManager } from "common/scripts/others/terrain.ts";
import { GELONet, SimulatedGELO, SimulatedObject, SimulatedScene } from "../../main/base.ts";
import { type Obstacle } from "../objects/static_body/obstacle.ts";
import { type StaticBody } from "../objects/static_body/static_body.ts";
import { type Building } from "../objects/static_body/building.ts";
import { BuildingDef } from "common/scripts/definitions/objects/buildings_base.ts";
import { join_gameadefinitions } from "common/scripts/definitions/game_defs.ts";

export type map_gen_position=(collider:Collider2D,map:SI_GameMap)=>Vec2
export type map_gen_valid=(collider:Collider2D,id:number,layer:number,mode:SpawnMode,map:SI_GameMap)=>boolean

export interface MapStructure{
    def:MapStructureDef
    shape:Polygon2D
    col:PolygonCollider2D
    circle_col:CircleCollider2D
    position:Vec2
}
export type SI_GameMap=SimulatedGELO&{
    scene: SimulatedScene
    id: string | number

    terrain:TerrainManager
    seed:number
    size:Vec2
    biome:MapBiomeDef

    minimap?:{
        enabled:boolean
        id:Record<number,MinimapObject>
        list:MinimapObject[]
    }
    rivers:River[]
    structures:MapStructure[]

    default_layer:number
    default_floor:FloorType

    bounds:Rect
    air_bounds:Rect

    default_spawn_mode:SpawnMode

    random:SeededRandom

    clamp_collider(position:Vec2,col:Collider2D):Vec2
    clamp(v:Vec2):void

    point_is_valid(collider:Collider2D,id:number,layer:number,mode:SpawnMode,map:SI_GameMap):boolean
    random_point_inside(collider:Collider2D,map:SI_GameMap):Vec2

    get_random_position(collider:Collider2D,id:number,layer:number,mode:SpawnMode,gp?:map_gen_position,valid?:map_gen_valid,maxAttempts?:number):Vec2|undefined
    
    generate_obstacle(def:ObstacleDef,spawn?:SpawnMode,layer?:Layers,gen_position?:map_gen_position,gen_valid?:map_gen_valid):Obstacle|undefined
    generate_building(def:BuildingDef,spawn?:SpawnMode,layer?:Layers,gen_position?:map_gen_position,gen_valid?:map_gen_valid):Building|undefined
    generate_object(name:string,layer?:Layers,spawn?:SpawnMode,gen_position?:map_gen_position,gen_valid?:map_gen_valid):SimulatedObject
    generate_objects(obj:MapObjectGeneration,gen_position?:map_gen_position,gen_valid?:map_gen_valid):void

    generate_fixed_object(o:MapObjectFixedGeneration,parent_position?:Vec2):void
    generate_structures(structures:MapStructureDef[],spawn:CircleCollider2D):void
    generate_structure_before(spawn:CircleCollider2D,def:MapStructureDef):MapStructure|undefined
    generate_structure_after(struct:MapStructure):void

    generate(definition:MapDef,seed?:number,minimap_enabled?:boolean):void

    add_river(river:River):River

}
export const si_gamemap:ComponentDef<SI_GameMap>={
    id_string:"si_gamemap",
    events:{
        [gel_events.bind]:function(){
            this.name_id="gamemap"
            this.net_type=GELONet.Start
            this.terrain=new TerrainManager()
            this.seed=0
            this.size=v2.zero()
            this.default_layer=Layers.Normal
            this.default_floor=FloorType.Void
            this.biome={floors:{},musics:[],textures:[]}
            this.bounds={min:v2.zero(),max:v2.zero()}
            this.air_bounds={min:v2.zero(),max:v2.zero()}
            this.default_spawn_mode=Spawn.grass
            this.rivers=[]
            this.structures=[]
        },
        [gel_events.net_encode](stream:Stream){
            stream.write_boolean_group(this.minimap?.enabled)
            stream.write_uint32(this.seed)
            stream.write_pos2(this.size)
            stream.write_uint8(this.default_floor)
            stream.write_int8(this.default_layer)
            stream.write_any(this.biome,2,2)
            stream.write_array(this.terrain.floors,(f)=>{
                stream.write_uint8(f.type)
                stream.write_int8(f.layer)
                stream.write_boolean_group(f.smooth,f.visible,f.tint!==undefined)
                if(f.tint!==undefined)stream.write_uint32(f.tint)
                stream.write_collider(f.hb)
            },3)
            if(this.minimap?.enabled){
                stream.write_array([...Object.values(this.minimap.id),...this.minimap.list],(v)=>{
                    stream.write_uint8(v.type)
                    switch(v.type){
                        case MinimapObjectType.Obstacle:{
                            stream.write_uint16(v.def)
                            stream.write_uint8(v.layer)
                            stream.write_pos2(v.position)
                            stream.write_float32(v.rotation)
                            stream.write_float32(v.scale)
                            stream.write_uint8(v.variation)
                            stream.write_uint8(v.skin)
                            break
                        }
                        case MinimapObjectType.Building:{
                            break
                        }
                        case MinimapObjectType.Region:{
                            stream.write_pos2(v.position)
                            stream.write_string_sized(v.name,1)
                            break
                        }
                    }
                },2)
            }
        },
    },
    methods:{
        clamp_collider(position:Vec2,col:Collider2D):Vec2{
            return col.clamp(position,this.bounds.min,this.bounds.max)
        },
        clamp(v:Vec2):void{
            v2m.clamp2(v,this.bounds.min,this.bounds.max)
        },

        point_is_valid(collider:Collider2D,id:number,layer:number,mode:SpawnMode,map:SI_GameMap){
            switch(mode.type){
                case SpawnModeType.any:
                    break
                case SpawnModeType.blacklist:{
                    const floor=map.terrain.get_floor_type(collider.position,layer,map.default_floor)
                    if(mode.list.includes(floor))return false
                    break
                }
                case SpawnModeType.whitelist:{
                    const floor=map.terrain.get_floor_type(collider.position,layer,map.default_floor)
                    if(!mode.list.includes(floor))return false
                    break
                }
                case SpawnModeType.river:{
                    let some=false
                    for(const river of map.rivers){
                        if(river.get_point_inside(collider.position)){
                            if(mode.list.length>0){
                                const floor=map.terrain.get_floor_type(collider.position,layer,map.default_floor)
                                if(!mode.list.includes(floor))continue
                            }
                            some=true
                            break
                        }
                    }
                    if(!some)return false
                    break
                }
            }
            const objs:SimulatedObject[]=map.scene.cells.collider_get_objects(collider,layer)
            for(const o of objs){
                if(o.id!==id){
                    if((o.object_type===ObjectType.StaticBody)&&!(o as StaticBody).physical.no_spawn_collision&&collider.colliding_with((o as StaticBody).spawn_collider??o.collider)){
                        return false
                    }
                }
            }
            return true
        },
        random_point_inside(_collider:Collider2D,map:SI_GameMap):Vec2{
            return v2.random2_s(v2.zero,map.size,map.random)
        },
        get_random_position(collider:Collider2D,id:number,layer:number,mode:SpawnMode,gp?:map_gen_position,valid?:map_gen_valid,maxAttempts:number=100):Vec2|undefined{
            if(mode.type===SpawnModeType.fixed)return mode.position
            let pos:Vec2|undefined=undefined
            let attempt=0
            if(!valid){
                valid=this.point_is_valid
            }
            if(!gp){
                gp=this.random_point_inside
            }
            const hb=collider.clone()
            while(!pos){
                if(attempt>=maxAttempts)break
                pos=gp!(hb,this)
                hb.copy_from(collider)
                hb.translate(pos)
                if(!valid!(hb,id,layer,mode,this)){
                    pos=undefined
                }
                attempt++
            }
            return pos
        },

        generate(definition:MapDef,seed:number=random.int(0,231412)){
            this.terrain.clear()
            this.rivers.length=0
            this.structures.length=0
            this.seed=seed
            this.minimap={
                enabled:true,
                id:{},
                list:[]
            }

            const random=new SeededRandom(definition.seed??seed)
            this.random=random

            this.scene.mode.loot_tables.clear()
            this.scene.mode.loot_tables.add_tables(definition.loot_tables)

            this.default_floor=definition.default_floor??FloorType.Void

            const bounds_size=definition.bounds_size===undefined?0:definition.bounds_size
            this.size=definition.size
            this.bounds=definition.bounds??{
                min:v2(-bounds_size,-bounds_size),
                max:v2(this.size.x+bounds_size,this.size.y+bounds_size)
            }
            this.air_bounds=definition.bounds??{
                min:v2(-40,-40),
                max:v2(this.size.x+40,this.size.y+40)
            }
            this.biome=definition.biome

            const loading=this.scene.loading_request
            loading.textures=[...new Set([...loading.textures,...definition.biome.textures,...definition.assets?.textures??[]])]
            if(definition.definitions){
                this.scene.app.definitions.add_definitions(definition.definitions)
                join_gameadefinitions(loading.definitions,definition.definitions)
            }
            //Terrain
            this.terrain.add_floor({
                type:definition.generation.base,
                hb:new RectCollider2D(v2(0,0),this.size),
                layer:this.default_layer,
                visible:true,
                smooth:false,
                tint:definition.generation.base_tint
            })
            for(const def of definition.generation.islands??[]){
                const position=def.position??v2.scale(this.size,0.5)
                const size=def.size??this.size
                const rect=RectCollider2D.centered(position,size)
                if(def.terrain){
                    const base=generate_terrain_shape(def.terrain,this.terrain,random,this.default_layer,position)
                    if(def.terrain.rivers){
                        const rivers=River.generate_rivers(base,def.terrain.rivers.defs,random)
                        this.rivers.push(...rivers)
                        for(const r of rivers){
                            for(const layer of r.layers){
                                this.terrain.add_floor({
                                    type:layer.floor,
                                    hb:layer.hb,
                                    visible:true,
                                    smooth:true,
                                    tint:layer.floor_tint,
                                    layer:layer.layer??this.default_layer,
                                })
                            }
                        }
                    }
                }
                this.generate_structures(def.structures??[],new CircleCollider2D(position,Math.max(size.x,size.y)*0.3))
                for(const spawn of def.spawn??[]){
                    this.generate_objects(spawn,(h,m)=>{
                        return v2(m.random.float(rect.min.x,rect.max.x),m.random.float(rect.min.y,rect.max.y))
                    })
                }
            }
            if(definition.generation.callback)definition.generation.callback(this)
            for(const spawn of definition.generation.spawn??[]){
                this.generate_objects(spawn)
            }

            this.net_dirty=true
        },

        generate_obstacle(def:ObstacleDef,spawn?:SpawnMode,layer?:number,gen_position?:map_gen_position,gen_valid?:map_gen_valid):Obstacle|undefined{
            const o=this.scene.add_object(this.scene.make_object(object_instance_type.obstacle),layer??this.default_layer,undefined,{def}) as Obstacle
            o.init()
            const p=this.get_random_position(o.physical.spawn_collider??o.base_collider,o.id,o.layer,spawn??o.def.spawnMode??this.default_spawn_mode,gen_position,gen_valid)
            if(!p){
                o.destroy()
                return undefined
            }
            o.set_position(p,true)
            const skin=Floors[this.terrain.get_floor_type(p,o.layer,this.default_floor) as FloorType]?.skin_apply
            if(skin&&def.assets?.frame?.biome_skins?.includes(skin))o.set_skin(skin)
            o.manager.cells.update_object(o)
            return o
        },
        generate_building(def:BuildingDef,spawn?:SpawnMode,layer?:number,gen_position?:map_gen_position,gen_valid?:map_gen_valid):Building|undefined{
            const b=this.scene.add_object(this.scene.make_object(object_instance_type.building),layer??this.default_layer,undefined,{def,side:this.random.int(0,3) as Orientation})
            const p=this.get_random_position(b.physical.spawn_collider??b.base_collider,b.id,b.layer,spawn??def.spawnMode??this.default_spawn_mode,gen_position,gen_valid)
            if(!p){
                b.destroy()
                return undefined
            }
            b.generate(p)
            return b
        },
        generate_object(name:string,layer?:Layers,spawn?:SpawnMode,gen_position?:map_gen_position,gen_valid?:map_gen_valid):SimulatedObject|undefined{
            let obj:SimulatedObject|undefined

            if(this.scene.app.definitions.creatures.exist(name)){
                /*const def=this.scene.app.definitions.creatures.getFromString(name)
                obj=this.scene.add_creature(v2(0,0),def,layer)
                const pos=this.getRandomPosition(obj.hitbox,obj.id,obj.layer,spawn??def.spawn??{
                    type:SpawnModeType.whitelist,
                    list:[FloorType.Grass,FloorType.Ice]
                },random,gen_position,gen_valid)
                if(!pos){
                    obj.destroy()
                    return
                }
                obj.position=pos*/
            }else if(this.scene.app.definitions.buildings.exist(name)){
                const def=this.scene.app.definitions.buildings.getFromString(name)
                obj=this.generate_building(def,spawn,layer,gen_position,gen_valid)
            }else if(this.scene.app.definitions.obstacles.exist(name)){
                const def=this.scene.app.definitions.obstacles.getFromString(name)
                obj=this.generate_obstacle(def,spawn,layer,gen_position,gen_valid)
            }else if(this.scene.app.definitions.vehicles.exist(name)){
                const def=this.scene.app.definitions.vehicles.getFromString(name)
                //obj=this.generate_vehicle(def,random,spawn,layer)
                //if(obj)(obj as Vehicle).physical_data.rotation=random.rad()
            }else if(this.scene.mode.loot_tables.tables.has(name)){
                const position:Vec2|undefined=this.get_random_position(new CircleCollider2D(v2(0,0),0.6),-1,layer??this.default_layer,spawn??this.default_spawn_mode,gen_position,gen_valid)
                if(!position)return
                const loot=this.scene.mode.get_loot(name)
                for(const data of loot){
                    const l=this.scene.add_object(this.scene.make_object(object_instance_type.loot),layer??this.default_layer,undefined,{data,position})
                    if(!obj)obj=l
                }
            }
            return obj
        },
        generate_objects(obj:MapObjectGeneration,gen_position?:map_gen_position,gen_valid?:map_gen_valid){
            const count=this.random.random1(obj.count)
            for(let idx=0;idx<count;idx++){
                const name=typeof obj.def==="string"?obj.def:this.random.weight2(obj.def).def
                this.generate_object(name,obj.layer,obj.spawn,gen_position,gen_valid)
            }
        },
        generate_fixed_object(obj:MapObjectFixedGeneration,parent_position:Vec2=v2.zero){
            switch(obj.type){
                case 1:{
                    const def=this.app.definitions.obstacles.getFromStringSafe(obj.def)
                    if(!def)break
                    const o=this.scene.add_object(this.scene.make_object(object_instance_type.obstacle),obj.layer??this.default_layer,undefined,{def}) as Obstacle
                    o.init(obj.rotation,obj.scale,obj.variation)
                    o.set_position(v2.add(obj.position,parent_position))
                    break
                }
                case 2:{
                    const def=this.app.definitions.buildings.getFromStringSafe(obj.def)
                    if(!def)break
                    const b=this.scene.add_object(this.scene.make_object(object_instance_type.building),obj.layer??this.default_layer,undefined,{def,side:obj.side??this.random.int(0,3)}) as Building
                    b.generate(v2.add(obj.position,parent_position))
                    break
                }
            }
        },
        generate_structures(structures:MapStructureDef[],spawn:CircleCollider2D){
            for(const def of structures){
                this.generate_structure_before(spawn,def)
            }
            for(const s of this.structures){
                this.generate_structure_after(s)
            }
        },
        generate_structure_before(spawn:CircleCollider2D,def:MapStructureDef):MapStructure|undefined{
            let position:Vec2|undefined=def.position
            const circle_hb=new CircleCollider2D(v2(0,0),def.radius)
            let attempts=100
            while(attempts>0&&position===undefined){
                position=spawn.random_point()
                circle_hb.position=position
                for(const o_s of this.structures){
                    if(o_s.circle_col.colliding_with(circle_hb)){
                        position=undefined
                        break
                    }
                }
                attempts--
            }
            if(!position)return
            const terrain_shape=generate_terrain_shape(def,this.terrain,this.random,this.default_layer,position)
            const struct:MapStructure={
                position:position,
                shape:terrain_shape,
                col:new PolygonCollider2D(terrain_shape),
                def:def,
                circle_col:circle_hb,
            }
            this.structures.push(struct)
            if(def.region&&this.minimap)this.minimap.list.push({type:MinimapObjectType.Region,name:def.region.name,position:v2.add(def.region.position,position)})
        },
        generate_structure_after(struct:MapStructure){
            for(const spawn of struct.def.spawn??[]){
                this.generate_objects(spawn,(h,m)=>{
                        const pos=m.random.random_in_circle(struct.circle_col.radius)
                        v2m.add(pos,pos,struct.circle_col.position)
                        return pos
                    },(col,id,layer,mode,map)=>{
                        const ok=struct.col.point_inside(col.position)&&map.point_is_valid(col,id,layer,mode,map)
                        return ok
                    }
                )
            }
        },
        add_river(river:River):River{
            this.rivers.push(river)
            for(const layer of river.layers){
                this.terrain.add_floor({
                    type:layer.floor,
                    hb:layer.hb,
                    visible:true,
                    smooth:true,
                    tint:layer.floor_tint,
                    layer:layer.layer??this.default_layer,
                })
            }
            return river
        }
    }
}