import { Angle, CheckpointContext, cloneDeep, Collider2D, NullCollider2D, Orientation, random, RotationMode, Stream, v2, Vec2 } from "common/engine/core.ts";
import { BuildingCeilingDef, BuildingDef, BuildingObjectObstacle, BuildingPuzzleDef, PuzzleAction, PuzzleCondition } from "common/scripts/definitions/objects/buildings_base.ts";
import { ScopeChange } from "common/scripts/definitions/utils.ts";
import { object_instance_type } from "common/scripts/others/constants.ts";
import { StaticBody } from "./static_body.ts";
import { type Obstacle } from "./obstacle.ts";
import { Walls } from "./walls.ts";
import { door_set, obstacle_events, type DoorObstacle, type PressObstacle } from "./behaviors.ts";

export type BuildingObstacleChild={obj:Obstacle,def:BuildingObjectObstacle,connections:Obstacle[]}
type PuzzleObstacle=Obstacle&Partial<DoorObstacle>&Partial<PressObstacle>

export class BuildingCeiling{
    def:BuildingCeilingDef
    collider:Collider2D
    alive:boolean
    connections:Obstacle[]
    scope_change?:ScopeChange
    constructor(def:BuildingCeilingDef,collider:Collider2D,connections:Obstacle[]){
        this.def=def
        this.collider=collider
        this.alive=true
        this.connections=connections
        this.scope_change=def.scope_change
    }
    can_below(col:Collider2D){
        return this.alive&&col.colliding_with(this.collider)
    }
}

export class BuildingPuzzle{
    def:BuildingPuzzleDef
    parent:Building
    id:string
    global:boolean

    code_value?:string
    code_size?:number
    current_code:string=""

    complete_activated:boolean=false
    complete_conditions?:PuzzleCondition[]
    complete_actions?:PuzzleAction[]

    fail_activated:boolean=false
    fail_conditions?:PuzzleCondition[]
    fail_actions?:PuzzleAction[]

    check_actions?:PuzzleAction[]

    current_actions:{actions:PuzzleAction[],tp:number}[]=[]

    connections:Obstacle[]=[]
    values:Map<Obstacle,string|undefined>=new Map()

    constructor(parent:Building,def:BuildingPuzzleDef){
        this.def=def
        this.parent=parent
        this.id=def.id_string??"main"
        this.global=def.global??false
        if(def.code){
            this.code_size=def.code.size
            this.code_value=def.code.value
        }
        this.complete_conditions=def.complete_conditions
        this.complete_actions=def.complete_actions
        this.fail_conditions=def.fail_conditions
        this.fail_actions=def.fail_actions
        this.check_actions=def.check_actions
    }
    get_object(id:number):PuzzleObstacle|undefined{
        return this.parent.objects_ids[id]
    }
    get_objects(id:number|number[]):PuzzleObstacle[]{
        const ret:PuzzleObstacle[]=[]
        for(const i of typeof id==="number"?[id]:id){
            const o=this.get_object(i)
            if(o)ret.push(o)
        }
        return ret
    }
    add_object(obj:Obstacle,puzzle_value?:string){
        this.values.set(obj,puzzle_value)
        this.connections.push(obj)
        obj.on(obstacle_events.interact,()=>this.input_piece(obj))
        obj.on(obstacle_events.die,()=>this.input_piece(obj))
    }
    input_piece(value:PuzzleObstacle){
        const pv=this.values.get(value)
        if(pv&&this.code_size){
            if(value.press?.activated||value.door){
                this.current_code+=pv
                if(this.current_code.length>=this.code_size){
                    this.check()
                    this.current_code=""
                }
            }
        }else{
            this.check()
        }
    }
    check(){
        if(!this.complete_activated&&this.complete_conditions&&this.check_conditions(this.complete_conditions)){
            this.complete_activated=true
            if(this.complete_actions)this.start_actions(this.complete_actions,1)
        }
        if(!this.fail_activated&&this.fail_conditions&&this.check_conditions(this.fail_conditions)){
            this.fail_activated=true
            if(this.fail_actions)this.start_actions(this.fail_actions,2)
        }
        if(this.check_actions)this.start_actions(this.check_actions)
    }
    check_conditions(conditions:PuzzleCondition[]):boolean{
        for(const c of conditions){
            let ok=false
            switch(c.type){
                case "code":{
                    if(c.dont_need_orden){
                        let code=""
                        for(const o of this.connections as PuzzleObstacle[]){
                            const v=this.values.get(o)
                            if(o.press?.activated&&v)code+=v
                        }
                        ok=code===(c.value??this.code_value??"")
                    }else{
                        ok=this.current_code===(c.value??this.code_value??"")
                    }
                    break
                }
                case "press":{
                    ok=true
                    for(const obj of this.get_objects(c.id??[])){
                        if(!obj.press?.activated){
                            ok=false
                            break
                        }
                    }
                    break
                }
                case "break":{
                    ok=true
                    for(const obj of this.get_objects(c.id??[])){
                        if(!obj.health?.dead){
                            ok=false
                            break
                        }
                    }
                    break
                }
            }
            if(c.negate)ok=!ok
            if(!ok)return false
        }
        return true
    }
    start_actions(actions:PuzzleAction[],tp:number=0){
        this.current_actions.push({actions:cloneDeep(actions),tp})
    }
    tick(dt:number){
        for(let i=0;i<this.current_actions.length;i++){
            const list=this.current_actions[i].actions
            const a=list[0]
            if(a){
                switch(a.type){
                    case "door":{
                        list.shift()
                        for(const o of this.get_objects(a.id)){
                            if(!o.door)continue
                            if(a.locked!==undefined)o.door.locked=a.locked
                            if(a.only_side!==undefined)o.door.only_side=a.only_side
                            if(a.open_state!==undefined)door_set(o as DoorObstacle,a.open_state)
                            o.set_dirty_part()
                        }
                        break
                    }
                    case "press":{
                        list.shift()
                        for(const o of this.get_objects(a.id)){
                            if(!o.press)continue
                            if(a.activated!==undefined)o.press.activated=a.activated
                            if(a.locked!==undefined)o.press.locked=a.locked
                            if(a.can_switch!==undefined)o.press.allow_switch=a.can_switch
                            o.set_dirty_part()
                        }
                        break
                    }
                    case "wait":{
                        a.time-=dt
                        if(a.time<=0)list.shift()
                        break
                    }
                    case "puzzle":{
                        list.shift()
                        const puzzle=a.id===undefined?this:this.parent.puzzles[a.id]
                        if(puzzle&&a.lock!==undefined){
                            puzzle.complete_activated=a.lock
                            puzzle.fail_activated=a.lock
                        }
                        break
                    }
                    case "check_fail":
                        list.shift()
                        break
                }
            }
            if(list.length===0){
                this.current_actions.splice(i,1)
                i--
            }
        }
    }
    encode(stream:Stream,ctx:CheckpointContext){
        stream.write_string(this.current_code)
        stream.write_boolean_group(this.complete_activated,this.fail_activated)
        stream.write_array(this.connections,(o)=>{
            stream.write_id(ctx.idco[o.id])
            stream.write_string(this.values.get(o)??"",1)
        },1)
        stream.write_array(this.current_actions,(a)=>{
            stream.write_uint8(a.tp)
            stream.write_any(a.actions)
        },1)
    }
    decode(stream:Stream,ctx:CheckpointContext){
        this.current_code=stream.read_string()
        const [complete,fail]=stream.read_boolean_group()
        this.complete_activated=complete
        this.fail_activated=fail
        this.connections.length=0
        this.values.clear()
        stream.read_array(()=>{
            const obj=this.parent.manager.objects[ctx.coid[stream.read_id()]] as Obstacle
            const value=stream.read_string(1)
            if(obj)this.add_object(obj,value===""?undefined:value)
        },1)
        this.current_actions=stream.read_array(()=>({
            tp:stream.read_uint8(),
            actions:stream.read_any() as PuzzleAction[]
        }),1)
    }
}

export class Building extends StaticBody{
    override instance_type:number=object_instance_type.building
    def!:BuildingDef

    puzzles:Record<string,BuildingPuzzle>={}

    override physical:{
        dirty:boolean
        side:Orientation
    }&StaticBody["physical"]={
        dirty:true,
        side:0,
        collider:new NullCollider2D(v2.zero()),
    }

    children:BuildingObstacleChild[]=[]
    objects_ids:Record<number,Obstacle>={}
    ceilings:BuildingCeiling[]=[]

    constructor(){
        super()
        this.allow_tick=true
        this.allow_net_update=true
        this.allow_checkpoint=true
    }
    on_create(args?:{def?:BuildingDef,side?:Orientation}){
        if(args?.def)this.set_definition(args.def)
        if(args?.def&&args.side!==undefined)this.init(args.side)
    }
    on_tick(dt:number){
        for(const p in this.puzzles){
            this.puzzles[p].tick(dt)
        }
    }
    on_net_update(){
        this.physical.dirty=false
    }

    set_definition(def:BuildingDef){
        if(this.def)return
        this.def=def
        if(def.collider)this.physical.collider=def.collider.clone()
        this.physical.no_collision=def.no_collisions??false
        this.physical.no_projectiles_collision=def.no_projectiles_collision??false
        this.physical.no_spawn_collision=def.no_spawn_collision??false
        this.physical.reflect_projectiles=def.reflect_bullets??false
        if(def.is_ghost){
            this.physical.no_collision=true
            this.physical.no_projectiles_collision=true
            this.physical.no_spawn_collision=false
        }
    }
    init(side:Orientation=random.int(0,3) as Orientation){
        this.physical.side=side
        this.physical.spawn_collider=(this.def.spawnCollider??this.physical.collider).transform(undefined,undefined,undefined,side)
        this.base_collider=this.physical.collider.transform(undefined,undefined,undefined,side)
        this.physical.dirty=true
        if(this.def.generate.stair_data){
            if(!this.physical.stairs)this.physical.stairs=[]
            this.physical.stairs.length=0
            for(const s of this.def.generate.stair_data){
                this.physical.stairs.push({base_collider:s.collider.transform(undefined,undefined,undefined,side),collider:s.collider,dest_layer:s.dest})
            }
        }
    }
    place(position:Vec2){
        this.position=position
        for(const p of this.def.generate.puzzles??[]){
            const puzzle=new BuildingPuzzle(this,p)
            this.puzzles[puzzle.id]=puzzle
        }
        if(this.physical.stairs)for(const s of this.physical.stairs){
            s.collider=s.base_collider.transform(this.position)
        }
    }
    after_generate(){
        this.ceilings.length=0
        for(const c of this.def.ceiling??[]){
            const conns:Obstacle[]=[]
            for(const conn of c.connections??[]){
                if(this.objects_ids[conn])conns.push(this.objects_ids[conn])
            }
            for(const o of conns)o.on(obstacle_events.die,()=>this.verify_childrens())
            this.ceilings.push(new BuildingCeiling(c,c.collider.transform(this.position,undefined,undefined,this.physical.side),conns))
        }
        this.update_collider()
        this.manager.cells.update_object(this)
        this.set_dirty_full()
    }
    generate(position:Vec2){
        this.place(position)
        const side=this.physical.side
        const srotation=Angle.side2rad(side)

        for(const f of this.def.generate.floors??[]){
            const hb=f.collider.transform(this.position,undefined,undefined,side)
            this.scene.map.terrain.add_floor({hb,smooth:false,layer:(f.layer??0)+this.layer,type:f.type,visible:f.visible??false})
        }
        for(const l of this.def.generate.loots??[]){
            const p=v2.add_with_orientation(this.position,l.position,side)
            for(const data of this.scene.mode.get_loot(l.table)){
                this.scene.add_object(this.scene.make_object(object_instance_type.loot)!,this.layer,undefined,{data,position:p})
            }
        }
        for(const wall of this.def.generate.walls??[]){
            const obj=this.scene.add_object(new Walls(),this.layer) as Walls
            obj.set_walls(wall,false)
            obj.set_position(v2.clone(this.position),side)
        }
        for(const d of this.def.generate.decals??[]){
            this.scene.add_object(this.scene.make_object(object_instance_type.decal)!,this.layer+(d.layer??0),undefined,{
                position:v2.add_with_orientation(this.position,d.position,side),
                rotation:(d.rotation??0)+srotation,
                def:this.app.definitions.decals.getFromString(d.def),
                tint:d.tint,
                scale:d.scale
            })
        }
        for(const o of this.def.generate.obstacles??[]){
            const def_name=typeof o.def==="string"?o.def:random.weight2(o.def)?.def
            if(!def_name)continue
            const def=this.app.definitions.obstacles.getFromString(def_name)
            let rotation=o.rotation??0
            if(def.rotation_mode===RotationMode.full)rotation+=srotation
            const obj=this.scene.add_object(this.scene.make_object(object_instance_type.obstacle)!,this.layer+(o.layer??0),undefined,{def}) as PuzzleObstacle
            if(o.id!==undefined)this.objects_ids[o.id]=obj
            obj.init(rotation,o.scale,o.variation,side,o.skin)
            obj.set_position(v2.add_with_orientation(this.position,o.position,side),o.allow_biome_skin)
            obj.manager.cells.update_object(obj)

            if(o.press_data&&obj.press){
                if(o.press_data.activated!==undefined)obj.press.activated=o.press_data.activated
                if(o.press_data.locked!==undefined)obj.press.locked=o.press_data.locked
                if(o.press_data.allow_switch!==undefined)obj.press.allow_switch=o.press_data.allow_switch
            }
            if(o.door_data&&obj.door){
                if(o.door_data.locked!==undefined)obj.door.locked=o.door_data.locked
                if(o.door_data.only_side!==undefined)obj.door.only_side=o.door_data.only_side
                if(o.door_data.open_state!==undefined)door_set(obj as DoorObstacle,o.door_data.open_state)
            }
            if(o.puzzle_piece){
                this.puzzles[o.puzzle_piece.id??"main"]?.add_object(obj,o.puzzle_piece.value)
            }
            this.children.push({obj,def:o,connections:[]})
        }
        for(const b of this.def.generate.sub_building??[]){
            const def_name=typeof b.def==="string"?b.def:random.weight2(b.def)?.def
            if(!def_name)continue
            const def=this.app.definitions.buildings.getFromString(def_name)
            const obj=this.scene.add_object(new Building(),this.layer+(b.layer??0),undefined,{def}) as Building
            obj.init(Angle.add_orientation(side,(b.rotation??0) as Orientation))
            obj.generate(v2.add_with_orientation(this.position,b.position,side))
        }
        for(const child of this.children){
            for(const conn of child.def.connections??[]){
                const connection=this.objects_ids[conn]
                if(!connection)continue
                child.connections.push(connection)
            }
            if(child.connections.length>0){
                child.obj.on(obstacle_events.die,(params)=>{
                    for(const c of child.connections){
                        if(c.def.imortal||c.health?.dead)continue
                        c.die({...params,amount:9999,resistence:10})
                    }
                })
            }
        }
        this.after_generate()
    }

    verify_childrens(){
        for(const child of this.ceilings){
            if(child.alive&&child.def.destroy){
                let alive_count=0
                for(const c of child.connections){
                    if(!c.health?.dead)alive_count++
                }
                if(alive_count<=child.def.destroy.count){
                    child.alive=false
                    this.set_dirty_part()
                }
            }
        }
    }
    on_encode_net(stream:Stream,full:boolean){
        stream.write_boolean_group(this.physical.dirty)
        if(full||this.physical.dirty){
            stream.write_pos2(this.position)
            stream.write_uint8(this.physical.side)
        }
        if(full){
            stream.write_uint16(this.def.id_number!)
        }
        stream.write_array(this.ceilings,(c)=>{
            stream.write_boolean_group(c.alive)
        },1)
    }
    on_encode_checkpoint(stream:Stream,ctx:CheckpointContext){
        stream.write_string(this.def.id_string,1)
        stream.write_pos2(this.position)
        stream.write_uint8(this.physical.side)
        stream.write_number_dict(this.objects_ids,(o)=>{
            stream.write_id(ctx.idco[o.id]??0)
        },1)
        stream.write_array(this.children.filter((c)=>c.connections.length>0),(c)=>{
            stream.write_id(ctx.idco[c.obj.id]??0)
            stream.write_array(c.connections,(o)=>stream.write_id(ctx.idco[o.id]??0),1)
        },2)
        stream.write_array(this.ceilings,(c)=>{
            stream.write_boolean_group(c.alive)
        },1)
        stream.write_array(Object.keys(this.puzzles),(p)=>{
            stream.write_string(p,1)
            this.puzzles[p].encode(stream,ctx)
        },1)
    }
    on_decode_checkpoint(stream:Stream,ctx:CheckpointContext){
        const def=this.app.definitions.buildings.getFromString(stream.read_string(1))
        const pos=stream.read_pos2()
        const side=stream.read_uint8() as Orientation
        const get=(id:number)=>this.manager.objects[ctx.coid[id]] as Obstacle|undefined
        const ids=stream.read_number_dict(()=>get(stream.read_id()),1)
        this.objects_ids={}
        for(const k in ids){
            if(ids[k])this.objects_ids[k]=ids[k]!
        }
        const conns=stream.read_array(()=>({
            obj:get(stream.read_id()),
            connections:stream.read_array(()=>get(stream.read_id()),1).filter((o)=>o!==undefined) as Obstacle[]
        }),2)

        this.set_definition(def)
        this.init(side)
        this.place(pos)
        this.children.length=0
        for(const c of conns){
            if(!c.obj)continue
            const child:BuildingObstacleChild={obj:c.obj,def:{def:c.obj.def.id_string,position:c.obj.position},connections:c.connections}
            this.children.push(child)
            c.obj.on(obstacle_events.die,(params)=>{
                for(const o of child.connections){
                    if(o.def.imortal||o.health?.dead)continue
                    o.die({...params,amount:9999,resistence:10})
                }
            })
        }
        this.after_generate()

        stream.read_array((i)=>{
            const [alive]=stream.read_boolean_group()
            if(this.ceilings[i])this.ceilings[i].alive=alive
        },1)
        stream.read_array(()=>{
            const id=stream.read_string(1)
            const puzzle=this.puzzles[id]??new BuildingPuzzle(this,{id_string:id})
            puzzle.decode(stream,ctx)
        },1)
    }
}
