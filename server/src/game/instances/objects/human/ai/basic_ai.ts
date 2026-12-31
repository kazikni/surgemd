import { Angle, astar_path2d, BaseObject2D, BTAction, BTCondition, type BTNode, BTSelector, BTSequence, BTState, CircleCollider2D, Collider2D, Numeric, ObjectManager2D, random, RectCollider2D, v2, Vec2 } from "common/engine/core.ts";
import { type GameItem } from "common/scripts/definitions/game_defs.ts";
import { type ConsumibleDef } from "common/scripts/definitions/items/consumibles.ts";
import { type GrenadeDef } from "common/scripts/definitions/items/grenades.ts";
import { GunClasses, type GunDef } from "common/scripts/definitions/items/guns.ts";
import { SideEffectType } from "common/scripts/definitions/player/effects.ts";
import { GameItemType } from "common/scripts/definitions/utils.ts";
import { InputActionType } from "common/scripts/net/input_packet.ts";
import { DeadzoneState, GameConstants, object_instance_type, ObjectType } from "common/scripts/others/constants.ts";
import { FireMode } from "common/scripts/others/item.ts";
import { type SimApplication, type SimObject } from "../../../../main/base.ts";
import { type BattleRoyale } from "../../../../modes/battle_royale.ts";
import { type Team } from "../../../../modes/teams.ts";
import { type SI_Deadzone } from "../../../gelo/deadzone.ts";
import { type Loot } from "../../loot.ts";
import { type Bullet } from "../../projectile/bullet.ts";
import { type Grenade } from "../../projectile/grenade.ts";
import { type DamageParams } from "../../projectile/projectile.ts";
import { type Building } from "../../static_body/building.ts";
import { type Obstacle } from "../../static_body/obstacle.ts";
import { type StaticBody } from "../../static_body/static_body.ts";
import { type SyncedParticle } from "../../synced_particle.ts";
import { human_events } from "../events.ts";
import { type Human } from "../human.ts";
import { ConsumibleItem, ConsumingAction, GrenadeItem, GunItem, MeleeItem, ReloadAction } from "../inventory/items.ts";
import { HumanAI } from "./human_ai.ts";

export interface BasicHumanAIParams{
    deadzone:boolean
    loot:boolean
    heal:boolean
    fight:boolean

    alert:boolean
    strafe:boolean
    smart_reload:boolean
    choose_weapon:boolean
    avoid_danger:boolean
    retreat:boolean
    frag:boolean
    cover:boolean
    group:boolean
    goap:boolean
    quickswitch:boolean
    smoke:boolean
    dual_quickswitch:boolean
    cook:boolean

    view:number
    reaction:number
    think_interval:number
    memory:number
    aim_error:number
    aim_lead:number
    turn_speed:number
    trigger_delay:number
    dodge:number
    heal_at:number
    retreat_at:number

    bravery:number
    aggression:number
    greed:number
    teamwork:number
    curiosity:number
}
type ParamsOf<T>={[K in keyof BasicHumanAIParams as BasicHumanAIParams[K] extends T?K:never]:BasicHumanAIParams[K]}
export type HumanAISkill=keyof ParamsOf<boolean>
export type HumanAITrait="bravery"|"aggression"|"greed"|"teamwork"|"curiosity"
export type HumanAICurve=Exclude<keyof ParamsOf<number>,HumanAITrait>

export const HumanAISkills:Record<HumanAISkill,number>={
    deadzone:0,
    loot:0,
    fight:1,
    heal:2,
    alert:2,
    strafe:3,
    smart_reload:3,
    choose_weapon:4,
    avoid_danger:4,
    retreat:5,
    frag:5,
    cover:6,
    group:6,
    goap:7,
    quickswitch:8,
    smoke:8,
    dual_quickswitch:9,
    cook:9,
}
export const HumanAICurves:Record<HumanAICurve,number[]>={
    view:          [0.55, 0.6,  0.65, 0.7,  0.75, 0.8,  0.85, 0.9,  0.95, 1,    1],
    reaction:      [1.2,  1,    0.8,  0.65, 0.54, 0.45, 0.37, 0.3,  0.24, 0.19, 0.15],
    think_interval:[0.7,  0.6,  0.5,  0.42, 0.35, 0.3,  0.26, 0.22, 0.18, 0.15, 0.12],
    memory:        [1,    1.5,  2.5,  3.5,  4.5,  5.5,  6.5,  7.5,  8.5,  9,    10],
    aim_error:     [2.4,  2,    1.6,  1.3,  1.05, 0.85, 0.68, 0.53, 0.4,  0.3,  0.22],
    aim_lead:      [0,    0,    0,    0.15, 0.3,  0.5,  0.6,  0.7,  0.8,  0.9,  0.95],
    turn_speed:    [3,    3.5,  4.5,  5.5,  7,    8.5,  10,   11.5, 13,   15,   17],
    trigger_delay: [0.5,  0.4,  0.32, 0.25, 0.19, 0.14, 0.1,  0.07, 0.04, 0.02, 0],
    dodge:         [0,    0,    0,    0,    0,    0,    0.25, 0.4,  0.55, 0.7,  0.85],
    heal_at:       [0,    0,    0.35, 0.45, 0.55, 0.65, 0.7,  0.75, 0.8,  0.8,  0.85],
    retreat_at:    [0,    0,    0,    0,    0,    0.25, 0.3,  0.35, 0.38, 0.4,  0.42],
}

const FocusSkills:Partial<Record<HumanAISkill,number>>={
    smoke:0.75,
    cook:0.75,
    goap:0.5,
    cover:0.5,
    frag:0.5,
    quickswitch:0.25,
    dual_quickswitch:0.25,
}
const DodgeFocus=0.75
const LowFocus=0.25
const LowFocusTicks=4
const FocusNear=22
const FocusFar=60

function make_skill_level(level:number):BasicHumanAIParams{
    const ret:Record<string,number|boolean>={bravery:0.5,aggression:0.5,greed:0.5,teamwork:0.5,curiosity:0.5}
    for(const [k,min] of Object.entries(HumanAISkills))ret[k]=level>=min
    for(const [k,curve] of Object.entries(HumanAICurves))ret[k]=curve[level]
    return ret as unknown as BasicHumanAIParams
}
export function trait_value(trait:number,low:number,neutral:number,high:number):number{
    return trait<0.5?Numeric.lerp(low,neutral,trait*2):Numeric.lerp(neutral,high,trait*2-1)
}

export function human_radius(human:Human):number{
    return GameConstants.humanoid.radius*human.scale
}
export function human_blocked_by(o:SimObject,ignore?:SimObject):boolean{
    if(o===ignore||o.object_type!==ObjectType.StaticBody)return false
    const physical=(o as StaticBody).physical
    return !physical.no_collision&&!physical.no_pathfinding_collision
}
export function human_statics_between(human:Human,a:Vec2,b:Vec2):StaticBody[]{
    const rect=new RectCollider2D(v2(Math.min(a.x,b.x)-1,Math.min(a.y,b.y)-1),v2(Math.max(a.x,b.x)+1,Math.max(a.y,b.y)+1))
    return human.manager.cells.collider_get_objects(rect,human.layer).filter((o)=>o.object_type===ObjectType.StaticBody) as unknown as StaticBody[]
}
export function human_can_walk(human:Human,position:Vec2,ignore?:SimObject):boolean{
    const side=v2.from_RadAngle(v2.lookTo(human.position,position)+Math.PI/2,human_radius(human)*0.9)
    const lines=[v2.zero(),side,v2.scale(side,-1)].map((s)=>[v2.add(human.position,s),v2.add(position,s)])
    for(const o of human_statics_between(human,human.position,position)){
        if(!human_blocked_by(o,ignore))continue
        if(lines.some(([a,b])=>o.collider.overlap_line(a,b)))return false
    }
    return true
}

export class HumanAIMovement{
    goal?:Vec2
    ignore?:SimObject
    tolerance:number=0.5
    dir?:number

    directions:number=8
    check_delay:number=0.25
    path_delay:number=1.5
    path_range:number=14
    path_iterations:number=1500

    unreachable:boolean=false

    private path:Vec2[]=[]
    private path_goal?:Vec2
    private path_timer:number=random.float(0,0.5)
    private check_timer:number=0
    private direct:boolean=true
    private steer:number=0

    private stuck_timer:number=0
    private stuck_position:Vec2=v2.zero()
    private unstuck_timer:number=0
    private unstuck_dir:number=0

    move_to(goal:Vec2,tolerance:number=0.5,ignore?:SimObject){
        if(!this.goal||v2.distance(this.goal,goal)>1)this.unreachable=false
        this.goal=v2.clone(goal)
        this.tolerance=tolerance
        this.ignore=ignore
        this.dir=undefined
    }
    move_dir(dir:number){
        this.dir=dir
        this.goal=undefined
        this.ignore=undefined
    }
    stop(){
        this.unreachable=false
        this.dir=undefined
        this.goal=undefined
        this.ignore=undefined
    }
    reset(){
        this.stop()
        this.path.length=0
        this.path_goal=undefined
        this.stuck_timer=0
        this.unstuck_timer=0
    }

    update(ai:HumanAI,dt:number){
        const human=ai.human
        this.path_timer-=dt
        this.check_timer-=dt
        let dir=this.dir
        if(this.goal){
            if(v2.distance(human.position,this.goal)<=this.tolerance)dir=undefined
            else dir=this.goal_dir(human,this.goal)
        }
        if(dir===undefined){
            ai.input.movement.scale=0
            this.stuck_timer=0
            this.unstuck_timer=0
            this.stuck_position=v2.clone(human.position)
            return
        }
        if(this.unstuck_timer>0){
            this.unstuck_timer-=dt
            dir=this.unstuck_dir
        }else if(this.update_stuck(human,dt)){
            this.unstuck_timer=random.float(0.3,0.7)
            this.unstuck_dir=dir+random.float(1.2,2.4)*(Math.random()<0.5?1:-1)
            this.path.length=0
            this.direct=false
            this.check_timer=this.check_delay
            ai.input.interact=true
        }
        ai.input.movement.dir=Numeric.normalize_rad(dir)
        ai.input.movement.scale=1
    }
    private update_stuck(human:Human,dt:number):boolean{
        this.stuck_timer+=dt
        if(this.stuck_timer<0.6)return false
        const stuck=v2.distance(human.position,this.stuck_position)<0.3
        this.stuck_timer=0
        this.stuck_position=v2.clone(human.position)
        return stuck
    }
    private goal_dir(human:Human,goal:Vec2):number{
        const straight=v2.lookTo(human.position,goal)
        if(this.check_timer<=0){
            this.check_timer=this.check_delay
            this.direct=human_can_walk(human,this.limit(human,goal,8),this.ignore)
            this.steer=this.direct?0:this.find_steer(human,straight)
        }
        if(this.direct){
            this.unreachable=false
            this.path.length=0
            return this.quantize(straight)
        }
        const moved=!this.path_goal||v2.distance(this.path_goal,goal)>3
        if((this.path.length===0||moved)&&this.path_timer<=0){
            this.path_timer=this.path_delay*random.float(0.8,1.2)
            this.path_goal=v2.clone(goal)
            this.path=this.find_path(human,this.limit(human,goal,this.path_range))
            this.unreachable=this.path.length===0
        }
        while(this.path.length>0&&v2.distance(human.position,this.path[0])<0.35)this.path.shift()
        if(this.path.length>0)return v2.lookTo(human.position,this.path[0])
        return straight+this.steer
    }
    private find_steer(human:Human,dir:number):number{
        for(const a of [0,0.5,-0.5,1,-1,1.5,-1.5]){
            if(human_can_walk(human,v2.add(human.position,v2.from_RadAngle(dir+a,1.5)),this.ignore))return a
        }
        return 0
    }
    private find_path(human:Human,goal:Vec2):Vec2[]{
        const ignore=this.ignore
        const blocked=(manager:ObjectManager2D<BaseObject2D>,collider:Collider2D,_x:number,_y:number,layer:number)=>{
            return (manager.cells.collider_get_objects(collider,layer) as unknown as SimObject[]).some((o)=>human_blocked_by(o,ignore)&&collider.colliding_with(o.collider))
        }
        return astar_path2d(human as unknown as BaseObject2D,human.base_collider,goal,blocked,{
            cellSize:0.6,
            maxIterations:this.path_iterations,
            dirs:[[1,0],[0,1],[-1,0],[0,-1]],
        })
    }
    private limit(human:Human,goal:Vec2,distance:number):Vec2{
        if(v2.distance(human.position,goal)<=distance)return goal
        return v2.add(human.position,v2.from_RadAngle(v2.lookTo(human.position,goal),distance))
    }
    private quantize(dir:number):number{
        if(this.directions<=0)return dir
        const step=Math.PI*2/this.directions
        return Math.round(dir/step)*step
    }
}

export class HumanAIAim{
    rotation:number=0
    speed:number=8
    follow:number=12

    look_to(rotation:number){
        this.rotation=rotation
    }
    look_at(human:Human,position:Vec2){
        this.rotation=v2.lookTo(human.position,position)
    }
    delta(ai:HumanAI):number{
        return Angle.delta_rad(this.rotation,ai.input.rotation)
    }
    update(ai:HumanAI,dt:number){
        const max=this.speed*dt
        const step=Numeric.clamp(this.delta(ai)*Numeric.dt_expo_inter(this.follow,dt),-max,max)
        ai.input.rotation=Numeric.normalize_rad(ai.input.rotation+step)
    }
}

export const HumanScreenSize=v2(9.6,5.4)
const SmokeRadius=1.3

export function human_view_size(human:Human,scale:number=1):Vec2{
    return v2.scale(HumanScreenSize,scale/human.zoom)
}
export function blocks_shots(o:StaticBody):boolean{
    return !o.physical.no_projectiles_collision&&!o.physical.passable_by_projectiles
}

export class HumanAIVision{
    human!:Human
    size:Vec2=v2.zero()

    humans:Human[]=[]
    loots:Loot[]=[]
    obstacles:Obstacle[]=[]
    statics:StaticBody[]=[]
    buildings:Building[]=[]
    grenades:Grenade[]=[]
    smokes:SyncedParticle[]=[]
    fires:SyncedParticle[]=[]

    clear(){
        this.humans.length=0
        this.loots.length=0
        this.obstacles.length=0
        this.statics.length=0
        this.buildings.length=0
        this.grenades.length=0
        this.smokes.length=0
        this.fires.length=0
    }
    update(human:Human,scale:number){
        this.human=human
        this.size=human_view_size(human,scale)
        this.clear()
        const margin=v2.add(this.size,v2(1,1))
        const rect=new RectCollider2D(v2.sub(human.position,margin),v2.add(human.position,margin))
        for(const o of human.manager.cells.collider_get_objects(rect,human.layer) as SimObject[]){
            if(o.destroyed||o===human)continue
            switch(o.object_type){
                case ObjectType.Human:
                    if(!(o as Human).dead)this.humans.push(o as Human)
                    break
                case ObjectType.Loot:
                    this.loots.push(o as Loot)
                    break
                case ObjectType.Grenade:
                    this.grenades.push(o as Grenade)
                    break
                case ObjectType.SyncedParticle:
                    if((o as SyncedParticle).def.scope_change)this.smokes.push(o as SyncedParticle)
                    else if((o as SyncedParticle).def.side_effect)this.fires.push(o as SyncedParticle)
                    break
                case ObjectType.StaticBody:
                    if(o.instance_type===object_instance_type.building)this.buildings.push(o as unknown as Building)
                    else if(o.instance_type===object_instance_type.obstacle)this.obstacles.push(o as unknown as Obstacle)
                    this.statics.push(o as unknown as StaticBody)
                    break
            }
        }
    }

    is_important_human(human:Human):boolean{
        const conn=human.app.players.humans_conn.get(human.id)
        return !conn?.is_bot||conn.priority_mode
    }
    on_screen(position:Vec2):boolean{
        const p=this.human.position
        return Math.abs(position.x-p.x)<=this.size.x&&Math.abs(position.y-p.y)<=this.size.y
    }
    under_roof(position:Vec2):boolean{
        const point=new CircleCollider2D(position,0.1)
        for(const b of this.buildings){
            for(const c of b.ceilings){
                if(c.can_below(point)&&(c.def.below?.deenabled||!c.can_below(this.human.collider)))return true
            }
        }
        return false
    }
    in_smoke(position:Vec2):boolean{
        return this.smokes.some((s)=>!s.destroyed&&v2.distance(s.position,position)<SmokeRadius)
    }
    visible(position:Vec2):boolean{
        return this.on_screen(position)&&!this.under_roof(position)&&!this.in_smoke(position)
    }
    shot_blocked(a:Vec2,b:Vec2):boolean{
        return this.statics.some((o)=>blocks_shots(o)&&o.collider.overlap_line(a,b))
    }
}

export type GoapState=Record<string,boolean>

export interface GoapAction<Ctx>{
    id:string
    requires:GoapState
    effects:GoapState
    cost(ctx:Ctx,state:GoapState):number
    valid?(ctx:Ctx):boolean
    enter?(ctx:Ctx):void
    run(ctx:Ctx,dt:number):BTState
    exit?(ctx:Ctx):void
}
export interface GoapGoal<Ctx>{
    id:string
    state:GoapState
    score(ctx:Ctx):number
}

export function goap_matches(state:GoapState,wanted:GoapState):boolean{
    for(const k in wanted){
        if((state[k]??false)!==wanted[k])return false
    }
    return true
}
export function goap_plan<Ctx>(ctx:Ctx,state:GoapState,goal:GoapState,actions:GoapAction<Ctx>[],depth:number=4):GoapAction<Ctx>[]|undefined{
    const options=actions.filter((a)=>a.valid?.(ctx)??true)
    let best:GoapAction<Ctx>[]|undefined
    let best_cost=Infinity
    const search=(current:GoapState,path:GoapAction<Ctx>[],cost:number)=>{
        if(goap_matches(current,goal)){
            best=[...path]
            best_cost=cost
            return
        }
        if(path.length>=depth)return
        for(const a of options){
            if(path.includes(a)||!goap_matches(current,a.requires)||goap_matches(current,a.effects))continue
            const total=cost+a.cost(ctx,current)
            if(total>=best_cost)continue
            path.push(a)
            search({...current,...a.effects},path,total)
            path.pop()
        }
    }
    search(state,[],0)
    return best
}

export class GoapRunner<Ctx>{
    goal?:GoapGoal<Ctx>
    plan:GoapAction<Ctx>[]=[]
    current?:GoapAction<Ctx>

    replan_delay:number=0.5
    min_delay:number=0.2
    private timer:number=0
    private last_state:string=""

    constructor(public goals:GoapGoal<Ctx>[],public actions:GoapAction<Ctx>[]){}

    stop(ctx:Ctx){
        this.current?.exit?.(ctx)
        this.current=undefined
        this.plan.length=0
        this.goal=undefined
        this.timer=0
        this.last_state=""
    }
    update(ctx:Ctx,state:GoapState,dt:number):BTState{
        this.timer+=dt
        const key=Object.keys(state).filter((k)=>state[k]).join()
        const changed=key!==this.last_state&&this.timer>=this.min_delay
        if(!this.current||changed||this.timer>=this.replan_delay){
            this.timer=0
            this.last_state=key
            this.make_plan(ctx,state)
        }
        if(!this.current)return BTState.Failure
        const result=this.current.run(ctx,dt)
        if(result===BTState.Success)this.next(ctx)
        else if(result===BTState.Failure)this.set_current(ctx,undefined)
        return BTState.Running
    }
    private make_plan(ctx:Ctx,state:GoapState){
        const goals=this.goals.map((goal)=>({goal,score:goal.score(ctx)})).filter((g)=>g.score>0).sort((a,b)=>b.score-a.score)
        for(const {goal} of goals){
            const plan=goap_plan(ctx,state,goal.state,this.actions)
            if(!plan||plan.length===0)continue
            this.goal=goal
            this.plan=plan
            this.set_current(ctx,plan[0])
            return
        }
        this.goal=undefined
        this.plan=[]
        this.set_current(ctx,undefined)
    }
    private next(ctx:Ctx){
        this.plan.shift()
        this.set_current(ctx,this.plan[0])
    }
    private set_current(ctx:Ctx,action?:GoapAction<Ctx>){
        if(this.current===action)return
        this.current?.exit?.(ctx)
        this.current=action
        action?.enter?.(ctx)
    }
}

export interface HumanAISighting{
    human:Human
    position:Vec2
    time:number
}

interface GroupMemory{
    time:number
    sightings:Map<number,HumanAISighting>
}

const memories=new WeakMap<Team,GroupMemory>()

export function human_group(human:Human):Team|undefined{
    const living=(human.scene.mode as Partial<BattleRoyale>).living
    return living?.groups?.of(human)??living?.teams?.of(human)
}

export class HumanAIGroup{
    team?:Team
    allies:Human[]=[]
    leader?:Human
    time:number=0

    private synced?:GroupMemory
    private offset:number=0

    update(human:Human,enabled:boolean,time:number){
        this.time=time
        this.team=enabled?human_group(human):undefined
        this.allies=this.team?.get_living_humans().filter((h)=>h!==human)??[]
        this.leader=this.find_leader(human)
    }
    private find_leader(human:Human):Human|undefined{
        if(this.allies.length===0)return undefined
        const players=human.app.players
        const real=this.allies.find((h)=>!h.knocked&&players.of(h)?.is_bot===false)
        if(real)return real
        const first=this.team!.get_not_knocked_humans()[0]
        return first===human?undefined:first
    }
    get knocked():Human|undefined{
        return this.allies.find((h)=>h.knocked)
    }
    private get memory():GroupMemory|undefined{
        if(!this.team||this.allies.length===0)return undefined
        let memory=memories.get(this.team)
        if(!memory){
            memory={time:0,sightings:new Map()}
            memories.set(this.team,memory)
        }
        if(this.synced!==memory){
            this.synced=memory
            this.offset=memory.time-this.time
        }
        memory.time=Math.max(memory.time,this.time+this.offset)
        return memory
    }
    report(enemy:Human){
        const memory=this.memory
        memory?.sightings.set(enemy.id,{human:enemy,position:v2.clone(enemy.position),time:memory.time})
    }
    is_reported(enemy:Human,max_age:number=3):boolean{
        const memory=this.memory
        const s=memory?.sightings.get(enemy.id)
        return s!==undefined&&memory!.time-s.time<=max_age
    }
    nearest_report(position:Vec2,max_distance:number,max_age:number=3):HumanAISighting|undefined{
        const memory=this.memory
        if(!memory)return undefined
        let best:HumanAISighting|undefined
        let best_distance=max_distance
        for(const [id,s] of memory.sightings){
            if(s.human.dead||s.human.destroyed||memory.time-s.time>max_age){
                memory.sightings.delete(id)
                continue
            }
            const distance=v2.distance(position,s.position)
            if(distance<best_distance){
                best=s
                best_distance=distance
            }
        }
        return best
    }
}

export enum HumanAIWeaponState{
    Ready,
    Firing,
    Switching,
    Reloading,
}
export interface HumanAIGun{
    hand:number
    item:GunItem
}

const SlowFireDelay=0.6
const SwitchTime=0.12
const MeleeHoldTime=0.12
const BurstTime=0.45

const ClassDistance:Record<GunClasses,number>={
    [GunClasses.Pistol]:5,
    [GunClasses.Shotgun]:3,
    [GunClasses.Sniper]:9,
    [GunClasses.Assault]:7,
    [GunClasses.SMG]:4.5,
    [GunClasses.DMR]:8,
    [GunClasses.LMG]:7.5,
    [GunClasses.Miscellaneous]:5,
    [GunClasses.Magic]:6,
}

export function gun_range(def:GunDef):number{
    return def.bullet?def.bullet.def.range/2.5:12
}
export function gun_distance(def:GunDef):number{
    return Math.min(ClassDistance[def.class]??6,gun_range(def)*0.6)
}
export function gun_is_slow(def:GunDef):boolean{
    return def.fire_mode===FireMode.Single&&(def.fire_delay??0)>=SlowFireDelay
}
export function gun_score(def:GunDef,distance:number,aim_error:number=0.3):number{
    if(distance>gun_range(def))return 0
    const width=Math.max(distance,0.5)*Math.tan(Angle.deg2rad(def.spread??0))+aim_error*Numeric.clamp(distance/8,0.1,1.5)*0.5
    const hit=Numeric.clamp(0.4/Math.max(width,0.01),0.05,1)
    const damage=def.bullet?def.bullet.def.damage*(def.bullet.count??1):60
    const burst=def.fire_mode===FireMode.Burst&&def.burst?def.burst.sequence:1
    return damage*burst*hit/Math.max(def.fire_delay??0.1,0.25)+damage*burst*hit*hit*0.6
}

export class HumanAIWeapon{
    state:HumanAIWeaponState=HumanAIWeaponState.Ready
    time:number=0

    private last_hand:number=-1
    private last_ammo:number=0
    private back_to:number=-1
    private burst_time:number=0
    private trigger_timer:number=0

    reset(){
        this.set_state(HumanAIWeaponState.Ready)
        this.back_to=-1
        this.last_hand=-1
        this.burst_time=0
        this.trigger_timer=0
    }
    set_state(state:HumanAIWeaponState){
        this.state=state
        this.time=0
    }

    item(human:Human):unknown{
        const inv=human.inventory
        return inv.slots[inv.hand_index]?.item
    }
    gun(human:Human):GunItem|undefined{
        const item=this.item(human)
        return item instanceof GunItem?item:undefined
    }
    melee(human:Human):MeleeItem|undefined{
        const item=this.item(human)
        return item instanceof MeleeItem?item:undefined
    }
    can_reload(human:Human,item:GunItem):boolean{
        return item.def.reload!==undefined&&(item.infinity_ammo()||human.inventory.amount(item.def.ammo_type)>0)
    }
    usable(human:Human,item:GunItem):boolean{
        return item.has_ammo()||this.can_reload(human,item)
    }
    guns(human:Human):HumanAIGun[]{
        const ret:HumanAIGun[]=[]
        human.inventory.hand_slots.forEach((s,hand)=>{
            if(s.item instanceof GunItem&&!s.empty&&this.usable(human,s.item))ret.push({hand,item:s.item})
        })
        return ret
    }
    has_gun(human:Human):boolean{
        return this.guns(human).length>0
    }
    loaded(human:Human):boolean{
        return this.guns(human).some((g)=>g.item.has_ammo())
    }
    empty_ratio(human:Human):number{
        let ret=0
        for(const g of this.guns(human)){
            const capacity=g.item.get_capacity()
            if(capacity>0&&this.can_reload(human,g.item))ret=Math.max(ret,1-g.item.ammo/capacity)
        }
        return ret
    }
    best(ai:BasicHumanAI,distance:number):HumanAIGun|undefined{
        const human=ai.human
        const current=this.item(human)
        const list=this.guns(human)
        const loaded=list.filter((g)=>g.item.has_ammo())
        const options=loaded.length>0?loaded:list
        if(!ai.params.choose_weapon)return list.find((g)=>g.item===current)??options[0]
        let best:HumanAIGun|undefined
        let best_score=-1
        for(const g of options){
            const waiting=ai.can("dual_quickswitch")&&g.item.use_delay>(g.item.def.switch_delay??0)+0.15
            const score=gun_score(g.item.def,distance,ai.params.aim_error)*(g.item===current?1.25:1)*(waiting?0.3:1)
            if(score>best_score){
                best=g
                best_score=score
            }
        }
        return best
    }

    switch_to(ai:BasicHumanAI,hand:number):boolean{
        const inv=ai.human.inventory
        const slot=inv.hand_slots[hand]
        if(!slot||slot.empty)return false
        if(slot.index===inv.hand_index)return true
        if(this.state===HumanAIWeaponState.Switching&&this.time<SwitchTime)return false
        ai.input.actions.push({type:InputActionType.set_hand,hand})
        this.set_state(HumanAIWeaponState.Switching)
        return false
    }
    hold_melee(ai:BasicHumanAI):boolean{
        this.back_to=-1
        return this.switch_to(ai,ai.human.inventory.hand_slots.findIndex((s)=>s.item instanceof MeleeItem))
    }
    hold_gun(ai:BasicHumanAI,distance:number):boolean{
        if(this.back_to!==-1)return false
        const best=this.best(ai,distance)
        if(!best){
            this.hold_melee(ai)
            return false
        }
        return this.switch_to(ai,best.hand)
    }
    reload(ai:BasicHumanAI):boolean{
        const human=ai.human
        this.back_to=-1
        if(human.actions.current_action instanceof ReloadAction)return true
        const pending=this.guns(human).filter((g)=>g.item.ammo<g.item.get_capacity()&&this.can_reload(human,g.item))
        if(pending.length===0)return false
        const current=this.item(human)
        const next=pending.find((g)=>g.item===current)??pending[0]
        if(this.switch_to(ai,next.hand))ai.input.reload=true
        return true
    }

    pull_trigger(ai:BasicHumanAI){
        const item=this.item(ai.human) as {def?:{fire_mode?:FireMode}}|undefined
        const single=item?.def?.fire_mode===FireMode.Single
        ai.input.use_weapon=!single||!ai.human.input.use_weapon
    }
    fire(ai:BasicHumanAI){
        const gun=this.gun(ai.human)
        if(gun&&(this.back_to!==-1||!gun.has_ammo()||this.trigger_timer>0))return
        this.pull_trigger(ai)
        if(gun&&gun.use_delay<=0&&this.state===HumanAIWeaponState.Ready)this.set_state(HumanAIWeaponState.Firing)
    }

    update(ai:BasicHumanAI,dt:number){
        const human=ai.human
        this.time+=dt
        this.update_back(ai)

        const gun=this.gun(human)
        if(!gun||gun.use_delay<=0)this.trigger_timer-=dt
        const hand=human.inventory.hand_index
        const shot=gun!==undefined&&hand===this.last_hand&&gun.ammo<this.last_ammo
        this.last_hand=hand
        this.last_ammo=gun?.ammo??0

        if(shot){
            this.trigger_timer=ai.params.trigger_delay
            this.after_shot(ai,gun)
        }
        this.burst_time=gun&&ai.input.use_weapon?this.burst_time+dt:0

        switch(this.state){
            case HumanAIWeaponState.Switching:
                if(this.time>=SwitchTime)this.set_state(HumanAIWeaponState.Ready)
                break
            case HumanAIWeaponState.Firing:
                if(gun&&!gun.has_ammo())this.set_state(HumanAIWeaponState.Reloading)
                else if(this.time>=0.2)this.set_state(HumanAIWeaponState.Ready)
                break
            case HumanAIWeaponState.Reloading:
                if(!(human.actions.current_action instanceof ReloadAction)&&this.time>0.3)this.set_state(HumanAIWeaponState.Ready)
                break
            case HumanAIWeaponState.Ready:
                if(human.actions.current_action instanceof ReloadAction)this.set_state(HumanAIWeaponState.Reloading)
                else if(gun)this.return_to_slow(ai,gun)
                break
        }
    }
    private can_quickswitch(ai:BasicHumanAI):boolean{
        return ai.can("quickswitch")&&!ai.scene.mode.rules.humans.no_quickswitch
    }
    private time_to_fire(from:GunItem,to:GunItem):number{
        const delay=to.def.switch_delay??0
        if(to.use_delay>delay)return to.use_delay
        return delay*(to.def.class_switch_multiply?.[from.def.class]??1)
    }
    private after_shot(ai:BasicHumanAI,gun:GunItem){
        if(!this.can_quickswitch(ai)||!ai.target||!gun_is_slow(gun.def))return
        const human=ai.human
        if(ai.can("dual_quickswitch")){
            const other=this.guns(human).find((g)=>g.item!==gun&&g.item.has_ammo())
            const distance=ai.target_distance
            if(other&&distance<=gun_range(other.item.def)&&this.time_to_fire(gun,other.item)<gun.use_delay-0.15){
                this.switch_to(ai,other.hand)
                return
            }
        }
        if(!gun.has_ammo())return
        const unload=gun.def.unload_delay
        if(unload===undefined||unload>=gun.use_delay-0.15)return
        const melee=human.inventory.hand_slots.findIndex((s)=>s.item instanceof MeleeItem)
        const back=human.inventory.hand_slots.findIndex((s)=>s.item===gun)
        if(melee===-1||back===-1)return
        this.switch_to(ai,melee)
        this.back_to=back
    }
    private update_back(ai:BasicHumanAI){
        if(this.back_to===-1||this.time<MeleeHoldTime)return
        const back=this.back_to
        this.back_to=-1
        this.switch_to(ai,back)
    }
    private return_to_slow(ai:BasicHumanAI,gun:GunItem){
        if(!ai.can("dual_quickswitch")||!this.can_quickswitch(ai)||!ai.target_clear||gun_is_slow(gun.def)||this.burst_time<BurstTime)return
        const distance=ai.target_distance
        const slow=this.guns(ai.human).find((g)=>g.item!==gun&&gun_is_slow(g.item.def)&&g.item.has_ammo()&&g.item.use_delay<=0&&gun_range(g.item.def)>=distance)
        if(slow)this.switch_to(ai,slow.hand)
    }
}

export function spot_free(ai:BasicHumanAI,position:Vec2):boolean{
    const collider=new CircleCollider2D(position,human_radius(ai.human)*0.95)
    return !ai.vision.statics.some((o)=>human_blocked_by(o)&&collider.colliding_with(o.collider))
}
export function spot_safe(ai:BasicHumanAI,position:Vec2):boolean{
    const dz=ai.deadzone
    return !dz||v2.distance(position,dz.position)<dz.radius-1
}
export function find_cover(ai:BasicHumanAI,threat:Vec2,max_distance:number=7):Vec2|undefined{
    const human=ai.human
    const radius=human_radius(human)
    const spots:{position:Vec2,score:number}[]=[]
    const add=(position:Vec2)=>{
        const distance=v2.distance(human.position,position)
        if(distance>max_distance)return
        const near=Math.max(4-v2.distance(threat,position),0)
        spots.push({position,score:distance+near*3})
    }
    for(const o of ai.vision.statics){
        if(o.destroyed||o.instance_type===object_instance_type.building||!blocks_shots(o)||o.physical.no_collision)continue
        const rect=o.collider.to_rect()
        const size=v2.scale(v2.sub(rect.max,rect.min),0.5)
        const half=Math.max(size.x,size.y)
        if(half<0.35||half>1.8)continue
        const center=v2.add(rect.min,size)
        add(v2.add(center,v2.from_RadAngle(v2.lookTo(threat,center),half+radius+0.15)))
    }
    for(let i=0;i<12;i++){
        for(const r of [2,4])add(v2.add(human.position,v2.from_RadAngle(i*Math.PI/6,r)))
    }
    if(ai.vision.shot_blocked(threat,human.position))spots.push({position:v2.clone(human.position),score:0})
    spots.sort((a,b)=>a.score-b.score)
    let tries=0
    for(const s of spots){
        if(++tries>20)break
        if(ai.vision.shot_blocked(threat,s.position)&&spot_safe(ai,s.position)&&(s.score===0||spot_free(ai,s.position)))return s.position
    }
    return undefined
}
export function find_angle(ai:BasicHumanAI,target:Vec2):Vec2|undefined{
    const human=ai.human
    const base=v2.lookTo(human.position,target)
    for(const distance of [0.8,1.6,2.6]){
        for(const a of [0.8,-0.8,1.5,-1.5]){
            const position=v2.add(human.position,v2.from_RadAngle(base+a,distance))
            if(!ai.vision.shot_blocked(position,target)&&human_can_walk(human,position)&&spot_safe(ai,position))return position
        }
    }
    return undefined
}
export function find_flank(ai:BasicHumanAI,target:Vec2,distance:number):Vec2|undefined{
    const human=ai.human
    const base=v2.lookTo(target,human.position)
    let best:Vec2|undefined
    let best_score=Infinity
    for(const side of [1,-1]){
        for(const a of [0.9,1.3,1.7]){
            const position=v2.add(target,v2.from_RadAngle(base+a*side,distance))
            if(ai.vision.shot_blocked(position,target)||!spot_free(ai,position)||!spot_safe(ai,position))continue
            const score=v2.distance(human.position,position)-a*1.5
            if(score<best_score){
                best=position
                best_score=score
            }
        }
    }
    return best
}

export class HumanAIDanger{
    escape?:number
    dodge?:number

    private scan_timer:number=random.float(0,0.1)
    private dodge_timer:number=0
    private escape_timer:number=0
    private seen=new Set<number>()

    update(ai:BasicHumanAI,dt:number){
        this.escape_timer-=dt
        if(ai.params.avoid_danger&&this.escape_timer<=0){
            this.escape_timer=0.12
            this.escape=this.find_escape(ai)
        }
        if(this.dodge_timer>0){
            this.dodge_timer-=dt
            if(this.dodge_timer<=0)this.dodge=undefined
        }
        this.scan_timer-=dt
        if(ai.params.alert&&this.scan_timer<=0){
            this.scan_timer=0.1
            this.scan_bullets(ai)
        }
    }
    private find_escape(ai:BasicHumanAI):number|undefined{
        const vision=ai.vision
        const position=ai.human.position
        const threats:{position:Vec2,radius:number}[]=[]
        for(const g of vision.grenades){
            if(g.destroyed||!vision.on_screen(g.position))continue
            const explosion=g.def.explosion?ai.app.definitions.explosions.getFromStringSafe(g.def.explosion):undefined
            if(!explosion||explosion.damage<=0)continue
            const end=v2.add(g.position,v2.scale(g.velocity,0.45))
            const radius=explosion.size.end+0.8
            if(v2.distance(position,end)<radius)threats.push({position:end,radius})
        }
        for(const f of vision.fires){
            if(!f.destroyed&&v2.distance(position,f.position)<1.2)threats.push({position:f.position,radius:1.2})
        }
        if(threats.length===0)return undefined
        let best:number|undefined
        let best_score=-Infinity
        for(let i=0;i<8;i++){
            const dir=i*Math.PI/4
            const end=v2.add(position,v2.from_RadAngle(dir,1.8))
            let score=human_can_walk(ai.human,end)?0:-6
            for(const t of threats)score+=Math.min(v2.distance(end,t.position)-t.radius,1)
            if(score>best_score){
                best=dir
                best_score=score
            }
        }
        return best
    }
    private scan_bullets(ai:BasicHumanAI){
        const human=ai.human
        if(this.seen.size>200)this.seen.clear()
        for(const o of ai.nearby(4.5)){
            if(o.object_type!==ObjectType.Bullet||this.seen.has(o.id))continue
            this.seen.add(o.id)
            const bullet=o as unknown as Bullet
            const owner=bullet.owner as Human|undefined
            if(!owner||owner===human||(owner.object_type===ObjectType.Human&&ai.scene.mode.is_ally(human,owner)))continue
            const dir=v2.from_RadAngle(bullet.angle)
            const rel=v2.sub(human.position,bullet.position)
            const ahead=v2.dot(rel,dir)
            if(ahead<0)continue
            ai.on_shot_heard(bullet.angle+Math.PI)
            const side=rel.x*-dir.y+rel.y*dir.x
            if(this.dodge!==undefined||Math.abs(side)>human_radius(human)+0.3||ai.focus<DodgeFocus||Math.random()>ai.params.dodge)continue
            const away=bullet.angle+(side>=0?1:-1)*Math.PI/2
            const free=human_can_walk(human,v2.add(human.position,v2.from_RadAngle(away,1)))
            this.dodge=free?away:away+Math.PI
            this.dodge_timer=random.float(0.2,0.4)
        }
    }
}

export type HumanAIGrenadeKind="damage"|"smoke"
enum ThrowPhase{
    Idle,
    Select,
    Hold,
    Release,
}
export class HumanAIThrower{
    cooldown:number=0
    private phase:ThrowPhase=ThrowPhase.Idle
    private time:number=0
    private def?:GrenadeDef
    private target:Vec2=v2.zero()

    get active():boolean{
        return this.phase!==ThrowPhase.Idle
    }
    find(ai:BasicHumanAI,kind:HumanAIGrenadeKind):GrenadeDef|undefined{
        for(const s of ai.human.inventory.item_slots){
            if(s.empty||!(s.item instanceof GrenadeItem)||!s.item.def.explosion)continue
            const explosion=ai.app.definitions.explosions.getFromStringSafe(s.item.def.explosion)
            if(!explosion)continue
            const particle=explosion.synced_particles?ai.app.definitions.synced_particles.getFromStringSafe(explosion.synced_particles.def):undefined
            if(kind==="smoke"?particle?.scope_change!==undefined:explosion.damage>0)return s.item.def
        }
        return undefined
    }
    private travel_time(def:GrenadeDef):number{
        return 3.6/def.gravity+(def.fuse?.ground?0:0.8/def.decays.ground_speed)
    }
    max_distance(def:GrenadeDef):number{
        return (def.throw_max_speed??0)*this.travel_time(def)
    }
    start(def:GrenadeDef,target:Vec2){
        this.def=def
        this.target=v2.clone(target)
        this.set_phase(ThrowPhase.Select)
    }
    cancel(){
        if(this.phase===ThrowPhase.Idle)return
        this.cooldown=Math.max(this.cooldown,2)
        this.set_phase(ThrowPhase.Idle)
    }
    private set_phase(phase:ThrowPhase){
        this.phase=phase
        this.time=0
    }
    tick(dt:number){
        this.cooldown-=dt
        this.time+=dt
    }
    update(ai:BasicHumanAI):boolean{
        const def=this.def
        if(!this.active||!def)return false
        const human=ai.human
        const inv=human.inventory
        const item=inv.slots[inv.hand_index]?.item
        const holding=item instanceof GrenadeItem&&item.def===def?item.holding:undefined
        this.aim(ai,def)
        ai.input.use_weapon=false
        switch(this.phase){
            case ThrowPhase.Select:{
                if(item instanceof GrenadeItem&&item.def===def){
                    if(this.time>0.2)this.set_phase(ThrowPhase.Hold)
                    break
                }
                const slot=inv.item_slots.findIndex((s)=>!s.empty&&s.item?.def===def)
                if(slot===-1||this.time>1.2)this.cancel()
                else ai.input.actions.push({type:InputActionType.use_item,slot})
                break
            }
            case ThrowPhase.Hold:{
                if(!(item instanceof GrenadeItem)||(!holding&&this.time>0.5)){
                    this.cancel()
                    break
                }
                const fuse=def.fuse?.allow_hand?(def.fuse.time??0):0
                const cook=ai.can("cook")?Math.max(fuse-3.6/def.gravity-0.6,0.3):0.3
                if(holding&&this.time>=cook&&Math.abs(ai.aim.delta(ai))<0.15)this.set_phase(ThrowPhase.Release)
                else ai.input.use_weapon=true
                break
            }
            case ThrowPhase.Release:
                if(!holding||this.time>0.6){
                    this.cooldown=random.float(5,9)
                    this.set_phase(ThrowPhase.Idle)
                }
                break
        }
        return this.active
    }
    private aim(ai:BasicHumanAI,def:GrenadeDef){
        const human=ai.human
        const speed=v2.dscale(v2.sub(this.target,human.position),this.travel_time(def))
        const wanted=v2.sub(speed,human.velocity)
        ai.aim.look_to(Math.atan2(wanted.y,wanted.x))
        ai.input.distance_to_aim=Numeric.clamp(v2.len(wanted)/(def.throw_max_speed??1),0,1)
    }
}

export class HumanAIWander{
    private heading:number=random.rad()
    private time:number=0
    private visited=new Set<number>()

    reset(){
        this.heading=random.rad()
        this.time=0
        this.visited.clear()
    }
    update(ai:BasicHumanAI){
        const goal=ai.movement.goal
        const unreachable=ai.movement.unreachable
        if(goal&&!unreachable&&ai.time<this.time&&v2.distance(ai.human.position,goal)>1.2)return
        this.time=ai.time+8
        ai.movement.move_to(this.pick_building(ai)??this.pick_point(ai,unreachable),0.5)
    }
    private pick_building(ai:BasicHumanAI):Vec2|undefined{
        const building=ai.vision.buildings.find((b)=>b.ceilings.length>0&&!this.visited.has(b.id)&&v2.distance(ai.human.position,b.position)>1.5)
        if(!building||Math.random()>=ai.trait("curiosity",0,0.6,1))return undefined
        this.visited.add(building.id)
        return building.position
    }
    private pick_point(ai:BasicHumanAI,blocked:boolean):Vec2{
        const position=ai.human.position
        this.heading+=blocked?random.float(1.5,4.7):random.float(-0.7,0.7)
        let point=position
        for(let i=0;i<8;i++){
            point=v2.add(position,v2.from_RadAngle(this.heading,random.float(5,12)))
            if(this.inside(ai,point)&&human_can_walk(ai.human,v2.add(position,v2.from_RadAngle(this.heading,2))))break
            this.heading+=random.float(0.6,1.6)*(Math.random()<0.5?1:-1)
        }
        return point
    }
    private inside(ai:BasicHumanAI,point:Vec2):boolean{
        const {min,max}=ai.scene.map.bounds
        if(point.x<min.x+2||point.y<min.y+2||point.x>max.x-2||point.y>max.y-2)return false
        const dz=ai.params.deadzone?ai.deadzone:undefined
        return !dz||v2.distance(point,dz.new_position)<Math.max(dz.new_radius*0.9,v2.distance(ai.human.position,dz.new_position))
    }
}

type Node=BTNode<BasicHumanAI>

function when(condition:(ai:BasicHumanAI)=>boolean,node:Node):Node{
    return new BTSequence([new BTCondition(condition),node])
}
function act(goal:string,run:(ai:BasicHumanAI)=>void):Node{
    return new BTAction((ai)=>{
        ai.set_goal(goal)
        run(ai)
        return BTState.Success
    })
}

export function retreat_from(ai:BasicHumanAI,threat:Vec2){
    const human=ai.human
    let dir=v2.lookTo(threat,human.position)
    const dz=ai.params.deadzone?ai.deadzone:undefined
    if(dz&&v2.distance(human.position,dz.new_position)>dz.new_radius*0.8){
        const safe=v2.from_RadAngle(v2.lookTo(human.position,dz.new_position))
        const away=v2.add(v2.from_RadAngle(dir),safe)
        if(v2.len(away)>0.3)dir=Math.atan2(away.y,away.x)
    }
    ai.movement.move_to(v2.add(human.position,v2.from_RadAngle(dir,6)),0.5)
}
export function combat_move(ai:BasicHumanAI,forward?:number){
    const gun=ai.weapon.gun(ai.human)
    const distance=ai.target_distance
    const ideal=(gun?Math.min(gun_distance(gun.def),Math.min(ai.vision.size.x,ai.vision.size.y)):5)*ai.trait("aggression",1.2,1,0.5)
    forward??=distance<ideal-1.5?-1:distance>ideal+1?1:0
    if(ai.time>=ai.strafe_time){
        const quick=ai.params.dodge*0.6
        ai.strafe_time=ai.time+random.float(0.6-quick*0.5,1.8-quick*1.6)
        ai.strafe_side=ai.params.strafe?(ai.strafe_side===0||Math.random()<0.7?(ai.strafe_side>0?-1:1):ai.strafe_side):0
    }
    const steady=gun!==undefined&&gun_is_slow(gun.def)&&gun.has_ammo()&&gun.use_delay<0.2&&ai.ready&&distance>2.5
    if(steady||(forward===0&&ai.strafe_side===0))ai.movement.stop()
    else ai.movement.move_dir(v2.lookTo(ai.human.position,ai.target_position)+Math.atan2(ai.strafe_side,forward))
}
export function approach(ai:BasicHumanAI){
    if(ai.target_visible&&ai.time>=ai.angle_time){
        ai.angle_time=ai.time+0.4
        ai.angle=find_angle(ai,ai.target_position)
    }
    if(ai.target_visible&&ai.angle)ai.movement.move_to(ai.angle,0.2)
    else ai.movement.move_to(ai.target_position,0.8)
}
function shoot_back(ai:BasicHumanAI){
    if(ai.target&&ai.target_visible&&ai.has_gun())ai.shoot()
    else ai.look_forward()
}

function Knocked():Node{
    return when((ai)=>ai.human.knocked,act("knocked",(ai)=>{
        const ally=ai.group.allies.find((h)=>!h.knocked)
        if(ally)ai.movement.move_to(ally.position,1)
        else if(ai.target)retreat_from(ai,ai.target_position)
        else ai.movement.stop()
    }))
}
function Danger():Node{
    return when((ai)=>ai.danger.escape!==undefined,act("danger",(ai)=>{
        ai.movement.move_dir(ai.danger.escape!)
        shoot_back(ai)
    }))
}
function Throwing():Node{
    return when((ai)=>ai.thrower.active,act("throw",(ai)=>{
        ai.thrower.update(ai)
        if(ai.smoke_spot&&ai.time<ai.smoke_time)ai.movement.move_to(ai.smoke_spot,0.4)
        else if(ai.target_clear)combat_move(ai,-1)
        else ai.movement.stop()
    }))
}
function zone_urgent(ai:BasicHumanAI):boolean{
    const dz=ai.params.deadzone?ai.deadzone:undefined
    if(!dz)return false
    const position=ai.human.position
    if(v2.distance(position,dz.position)>dz.radius-0.5)return true
    return dz.state===DeadzoneState.Advancing&&v2.distance(position,dz.new_position)>dz.new_radius*0.9
}
function zone_soon(ai:BasicHumanAI):boolean{
    const dz=ai.params.deadzone?ai.deadzone:undefined
    return dz!==undefined&&v2.distance(ai.human.position,dz.new_position)>dz.new_radius*0.9
}
function MoveToZone(goal:string):Node{
    let offset:Vec2|undefined
    return act(goal,(ai)=>{
        const dz=ai.deadzone
        if(!dz)return
        offset??=random.random_in_circle(0.7)
        ai.movement.move_to(v2.add(dz.new_position,v2.scale(offset,dz.new_radius)),0.5)
        shoot_back(ai)
    })
}
function Flee():Node{
    return when((ai)=>!ai.params.fight&&ai.hurt_time>0&&ai.alert_position!==undefined,act("flee",(ai)=>{
        retreat_from(ai,ai.alert_position!)
        ai.look_forward()
    }))
}

function Afraid():Node{
    return when((ai)=>ai.afraid,act("afraid",(ai)=>{
        retreat_from(ai,ai.target_position)
        shoot_back(ai)
        if(ai.lost_time>1.5)ai.clear_target()
    }))
}

function wants_heal(ai:BasicHumanAI):boolean{
    return ai.params.heal&&(ai.consuming||(ai.health<ai.params.heal_at&&ai.find_heal()!==-1))
}
function wants_reload(ai:BasicHumanAI):boolean{
    return ai.params.smart_reload&&ai.weapon.empty_ratio(ai.human)>0.35
}
function in_combat(ai:BasicHumanAI):boolean{
    if(!ai.target)return false
    if(!ai.has_gun())return ai.target_visible&&(ai.target_distance<4.5||!ai.loot_target)
    if(ai.target_clear)return true
    if(ai.greedy)return false
    if(ai.can("goap"))return true
    return !(ai.blocked_time>0.8&&(wants_heal(ai)||wants_reload(ai)))
}
function Retreat():Node{
    let cover:Vec2|undefined
    let cover_time=-1
    return when((ai)=>ai.params.retreat&&ai.health<ai.retreat_at&&(ai.consuming||ai.find_heal()!==-1),act("retreat",(ai)=>{
        if(ai.can("cover")&&ai.time-cover_time>0.6){
            cover_time=ai.time
            cover=find_cover(ai,ai.target_position)
        }
        if(!ai.target_clear&&(ai.blocked_time>0.5||ai.vision.shot_blocked(ai.target_position,ai.human.position))){
            ai.movement.stop()
            ai.aim_at_target()
            ai.use_heal()
            return
        }
        if(ai.can("cover")&&cover)ai.movement.move_to(cover,0.35)
        else retreat_from(ai,ai.target_position)
        shoot_back(ai)
    }))
}
function ThrowFrag():Node{
    return when((ai)=>{
        if(!ai.can("frag")||ai.thrower.cooldown>0||ai.target_distance<5||ai.lost_time>3)return false
        if(ai.target_clear&&ai.weapon.loaded(ai.human))return false
        const def=ai.thrower.find(ai,"damage")
        return def!==undefined&&ai.target_distance<ai.thrower.max_distance(def)
    },act("throw",(ai)=>{
        ai.thrower.start(ai.thrower.find(ai,"damage")!,ai.target_position)
    }))
}
function Fight():Node{
    return act("fight",(ai)=>{
        if(!ai.has_gun()){
            ai.strike()
            if(ai.movement.unreachable&&!ai.target_clear)ai.give_up_target()
            return
        }
        if(ai.target_clear){
            ai.shoot()
            const gun=ai.weapon.gun(ai.human)
            combat_move(ai,gun&&!gun.has_ammo()&&ai.params.strafe?-1:undefined)
            return
        }
        ai.weapon.hold_gun(ai,ai.target_distance)
        ai.aim_at_target()
        if(ai.movement.unreachable||(ai.target_distance<1&&!ai.target_visible))ai.give_up_target()
        else if(ai.holding)ai.movement.stop()
        else approach(ai)
    })
}
function Plan():Node{
    return when((ai)=>ai.can("goap"),new BTAction((ai)=>{
        ai.set_goal("plan")
        return ai.planner.update(ai,combat_state(ai),ai.dt)===BTState.Failure?BTState.Failure:BTState.Success
    }))
}
function Combat():Node{
    return when(in_combat,new BTSelector([Plan(),Retreat(),ThrowFrag(),Fight()]))
}

function Heal():Node{
    return when(wants_heal,act("heal",(ai)=>{
        ai.movement.stop()
        if(ai.alert_time>0&&ai.alert_position)ai.aim.look_at(ai.human,ai.alert_position)
        ai.use_heal()
    }))
}
function Reload():Node{
    return when(wants_reload,act("reload",(ai)=>{
        ai.weapon.reload(ai)
        ai.wander.update(ai)
        ai.look_forward()
    }))
}
function Alert():Node{
    return when((ai)=>ai.params.alert&&ai.alert_time>0&&ai.alert_position!==undefined&&!ai.greedy,act("alert",(ai)=>{
        const position=ai.alert_position!
        ai.aim.look_at(ai.human,position)
        if(!ai.has_gun()){
            retreat_from(ai,position)
            return
        }
        ai.weapon.hold_gun(ai,5)
        const weak=ai.health<ai.retreat_at
        const cover=ai.can("cover")&&weak?find_cover(ai,position):undefined
        if(cover)ai.movement.move_to(cover,0.4)
        else if(weak)retreat_from(ai,position)
        else if(ai.params.strafe)ai.movement.move_to(position,2)
        else ai.movement.stop()
    }))
}
function Group():Node{
    return when((ai)=>{
        const knocked=ai.group.knocked
        if(knocked&&ai.params.teamwork>0.25)return v2.distance(ai.human.position,knocked.position)>2.5
        const leader=ai.group.leader
        return leader!==undefined&&leader.layer===ai.human.layer&&v2.distance(ai.human.position,leader.position)>(ai.loot_target?9:5)*ai.trait("teamwork",4,1,0.6)
    },act("group",(ai)=>{
        ai.movement.move_to(((ai.params.teamwork>0.25?ai.group.knocked:undefined)??ai.group.leader!).position,2)
        ai.look_forward()
    }))
}

function take_loot(ai:BasicHumanAI,loot:Loot){
    const human=ai.human
    ai.movement.move_to(loot.position,0.2)
    ai.look_forward()
    if(!human.collider.colliding_with(loot.collider))return
    const def=loot.loot_data.item
    if(def.item_type===GameItemType.gun&&!human.inventory.can_auto_take(def)){
        const worst=ai.worst_gun()
        const hand=human.inventory.hand_slots.findIndex((s)=>s.item!==undefined&&s.item===worst)
        if(!ai.weapon.switch_to(ai,hand))return
    }
    ai.input.interact=true
}
function break_obstacle(ai:BasicHumanAI,obstacle:Obstacle){
    const human=ai.human
    ai.weapon.hold_melee(ai)
    ai.aim.look_at(human,obstacle.position)
    if(ai.can_hit(obstacle)){
        ai.movement.stop()
        ai.weapon.fire(ai)
    }else{
        ai.movement.move_to(obstacle.position,Math.min(v2.distance(human.position,obstacle.position),0.3),obstacle)
    }
}
function TakeLoot():Node{
    return when((ai)=>{
        const target=ai.loot_target
        if(!target)return false
        if(target.destroyed||(target as Obstacle).health?.dead){
            ai.loot_target=undefined
            ai.think_soon()
            return false
        }
        ai.loot_time+=ai.dt
        if(ai.loot_time<=12&&!ai.movement.unreachable)return true
        ai.ignore(target)
        ai.movement.stop()
        return false
    },act("loot",(ai)=>{
        const target=ai.loot_target!
        if(target.object_type===ObjectType.Loot)take_loot(ai,target as Loot)
        else break_obstacle(ai,target as Obstacle)
    }))
}
function Wander():Node{
    return act("wander",(ai)=>{
        ai.wander.update(ai)
        ai.look_forward()
    })
}

export function BasicHumanTree():Node{
    return new BTSelector([
        Knocked(),
        Danger(),
        Throwing(),
        when(zone_urgent,MoveToZone("deadzone")),
        Flee(),
        Afraid(),
        Combat(),
        Heal(),
        Reload(),
        Alert(),
        Group(),
        TakeLoot(),
        when(zone_soon,MoveToZone("rotate")),
        Wander(),
    ])
}

const ContactTime=1.2
const CoverTolerance=0.35

type CombatAction=GoapAction<BasicHumanAI>
type CombatGoal=GoapGoal<BasicHumanAI>

function best_range(ai:BasicHumanAI):number{
    const gun=ai.weapon.best(ai,ai.target_distance)
    return gun?gun_range(gun.item.def)*0.9:1
}
function wait_time(ai:BasicHumanAI):number{
    const gun=ai.weapon.gun(ai.human)
    return gun?Math.max(gun.use_delay,0):0
}
export function in_cover(ai:BasicHumanAI):boolean{
    if(!ai.target)return true
    if(ai.vision.in_smoke(ai.human.position))return true
    if(ai.target_clear)return false
    return ai.blocked_time>1||ai.vision.shot_blocked(ai.target_position,ai.human.position)
}
export function combat_state(ai:BasicHumanAI):GoapState{
    return {
        loaded:ai.weapon.loaded(ai.human),
        armed:ai.has_gun(),
        in_cover:in_cover(ai),
        contact:ai.target_clear||ai.blocked_time<ContactTime,
        close:ai.target_distance<=best_range(ai),
        healthy:ai.health>=ai.params.heal_at,
        enemy_down:false,
    }
}

export function CombatGoals():CombatGoal[]{
    return [
        {
            id:"survive",
            state:{healthy:true},
            score(ai){
                if(ai.health>=ai.params.heal_at||ai.find_heal()===-1)return 0
                if(!ai.target_clear)return 80
                if(ai.health>=ai.retreat_at)return 0
                const winning=ai.target!.health.value<ai.human.health.value&&ai.weapon.loaded(ai.human)
                return winning||ai.target_distance<2.5?40:80
            },
        },
        {
            id:"kill",
            state:{enemy_down:true},
            score:()=>60,
        },
        {
            id:"reposition",
            state:{in_cover:true},
            score:()=>20,
        },
    ]
}
export function CombatActions():CombatAction[]{
    let cover:Vec2|undefined
    let cover_time=-1
    let flank:Vec2|undefined
    const get_cover=(ai:BasicHumanAI)=>{
        if(ai.time-cover_time>0.4){
            cover_time=ai.time
            cover=find_cover(ai,ai.target_position)
        }
        return cover
    }
    return [
        {
            id:"take_cover",
            requires:{in_cover:false},
            effects:{in_cover:true},
            valid:(ai)=>get_cover(ai)!==undefined,
            cost:(ai)=>(0.5+v2.distance(ai.human.position,cover!)/3)*ai.trait("aggression",0.5,1,2.5),
            run(ai){
                const spot=get_cover(ai)
                if(!spot)return BTState.Failure
                if(ai.target_clear)ai.shoot()
                else ai.aim_at_target()
                ai.movement.move_to(spot,CoverTolerance)
                if(ai.movement.unreachable)return BTState.Failure
                return in_cover(ai)&&v2.distance(ai.human.position,spot)<=CoverTolerance+0.1?BTState.Success:BTState.Running
            },
        },
        {
            id:"retreat",
            requires:{in_cover:false},
            effects:{in_cover:true},
            cost:()=>4,
            run(ai){
                retreat_from(ai,ai.target_position)
                if(ai.target_clear)ai.shoot()
                return in_cover(ai)?BTState.Success:BTState.Running
            },
        },
        {
            id:"throw_smoke",
            requires:{in_cover:false},
            effects:{in_cover:true},
            valid:(ai)=>ai.can("smoke")&&ai.target_clear&&ai.health<ai.retreat_at&&ai.thrower.cooldown<=0&&ai.target_distance>3&&ai.thrower.find(ai,"smoke")!==undefined,
            cost:()=>2,
            enter(ai){
                const def=ai.thrower.find(ai,"smoke")
                if(!def)return
                ai.smoke_spot=v2.clone(ai.human.position)
                ai.smoke_time=ai.time+7
                ai.thrower.start(def,ai.smoke_spot)
            },
            run:()=>BTState.Success,
        },
        {
            id:"enter_smoke",
            requires:{in_cover:false},
            effects:{in_cover:true},
            valid(ai){
                if(ai.time>ai.smoke_time)ai.smoke_spot=undefined
                return ai.smoke_spot!==undefined
            },
            cost:(ai)=>0.5+v2.distance(ai.human.position,ai.smoke_spot!)/3,
            run(ai){
                if(!ai.smoke_spot)return BTState.Failure
                if(ai.target_clear)ai.shoot()
                else ai.aim_at_target()
                ai.movement.move_to(ai.smoke_spot,0.4)
                return ai.vision.in_smoke(ai.human.position)?BTState.Success:BTState.Running
            },
        },
        {
            id:"heal",
            requires:{in_cover:true},
            effects:{healthy:true},
            valid:(ai)=>ai.find_heal()!==-1||ai.consuming,
            cost:()=>2,
            run(ai){
                if(ai.health>=ai.params.heal_at)return BTState.Success
                if(!in_cover(ai)&&!ai.consuming)return BTState.Failure
                ai.movement.stop()
                ai.aim_at_target()
                return ai.use_heal()?BTState.Running:BTState.Failure
            },
        },
        {
            id:"reload",
            requires:{armed:true},
            effects:{loaded:true},
            valid:(ai)=>ai.weapon.empty_ratio(ai.human)>0.5,
            cost:(_ai,state)=>state.in_cover?1.5:4,
            run(ai){
                ai.aim_at_target()
                if(ai.target_clear)combat_move(ai,-1)
                else ai.movement.stop()
                if(ai.weapon.loaded(ai.human)&&(ai.target_clear||ai.weapon.empty_ratio(ai.human)<0.3))return BTState.Success
                return ai.weapon.reload(ai)?BTState.Running:BTState.Failure
            },
        },
        {
            id:"shoot",
            requires:{loaded:true,close:true,contact:true},
            effects:{enemy_down:true},
            cost(ai,state){
                const wait=wait_time(ai)
                return state.in_cover?1+wait:1.5+wait*3
            },
            run(ai){
                if(ai.target_clear){
                    ai.shoot()
                    combat_move(ai)
                    return BTState.Running
                }
                ai.weapon.hold_gun(ai,ai.target_distance)
                ai.aim_at_target()
                if(wait_time(ai)>0.3||ai.holding)ai.movement.stop()
                else approach(ai)
                return ai.blocked_time>ContactTime?BTState.Failure:BTState.Running
            },
        },
        {
            id:"throw_frag",
            requires:{contact:false},
            effects:{contact:true,close:true},
            valid(ai){
                if(ai.target_clear||ai.lost_time>5||ai.thrower.cooldown>0)return false
                const def=ai.thrower.find(ai,"damage")
                return def!==undefined&&ai.target_distance>5&&ai.target_distance<ai.thrower.max_distance(def)
            },
            cost:()=>0.8,
            enter(ai){
                const def=ai.thrower.find(ai,"damage")
                if(def)ai.thrower.start(def,ai.target_position)
            },
            run:()=>BTState.Success,
        },
        {
            id:"flank",
            requires:{contact:false},
            effects:{contact:true,close:true},
            valid(ai){
                if(ai.lost_time>ai.params.memory*0.7)return false
                const gun=ai.weapon.best(ai,5)
                flank??=find_flank(ai,ai.target_position,gun?Math.min(gun_distance(gun.item.def),5):3)
                return flank!==undefined
            },
            cost:(ai)=>(0.8+v2.distance(ai.human.position,flank!)/4)*ai.trait("aggression",3,1,0.5),
            run(ai){
                if(!flank)return BTState.Failure
                if(ai.target_clear)return BTState.Success
                ai.weapon.hold_gun(ai,4)
                ai.aim_at_target()
                ai.movement.move_to(flank,0.5)
                if(ai.movement.unreachable)return BTState.Failure
                if(v2.distance(ai.human.position,flank)>0.6)return BTState.Running
                if(ai.target_distance<4&&!ai.target_visible)ai.clear_target()
                return BTState.Success
            },
            exit(){
                flank=undefined
            },
        },
        {
            id:"advance",
            requires:{},
            effects:{contact:true,close:true},
            cost:(ai)=>(2+ai.target_distance/3)*ai.trait("aggression",1.5,1,0.5),
            run(ai){
                if(ai.target_clear){
                    ai.shoot()
                    if(ai.target_distance<=best_range(ai))return BTState.Success
                }else{
                    ai.weapon.hold_gun(ai,Math.min(ai.target_distance,5))
                    ai.aim_at_target()
                    if(ai.movement.unreachable||(ai.target_distance<1.2&&!ai.target_visible)){
                        ai.give_up_target()
                        return BTState.Success
                    }
                    if(ai.holding){
                        ai.movement.stop()
                        return BTState.Running
                    }
                }
                approach(ai)
                return BTState.Running
            },
        },
        {
            id:"melee",
            requires:{armed:false},
            effects:{enemy_down:true},
            cost:(ai)=>2+ai.target_distance,
            run(ai){
                if(!ai.target_visible&&ai.target_distance<1){
                    ai.clear_target()
                    return BTState.Success
                }
                ai.strike()
                if(ai.movement.unreachable&&!ai.target_clear)ai.give_up_target()
                return BTState.Running
            },
        },
    ]
}
export function MakeCombatPlanner():GoapRunner<BasicHumanAI>{
    const ret=new GoapRunner(CombatGoals(),CombatActions())
    ret.replan_delay=random.float(0.45,0.6)
    return ret
}

const LootDistance=6
const BetterGunRatio=1.4

export class BasicHumanAI extends HumanAI{
    static skill_level:BasicHumanAIParams[]=HumanAICurves.view.map((_,level)=>make_skill_level(level))

    params:BasicHumanAIParams

    movement:HumanAIMovement=new HumanAIMovement()
    aim:HumanAIAim=new HumanAIAim()
    vision:HumanAIVision=new HumanAIVision()
    weapon:HumanAIWeapon=new HumanAIWeapon()
    danger:HumanAIDanger=new HumanAIDanger()
    thrower:HumanAIThrower=new HumanAIThrower()
    group:HumanAIGroup=new HumanAIGroup()
    wander:HumanAIWander=new HumanAIWander()

    tree:BTNode<BasicHumanAI>
    planner:GoapRunner<BasicHumanAI>
    goal:string=""

    target?:Human
    target_visible:boolean=false
    target_clear:boolean=false
    target_position:Vec2=v2.zero()
    target_velocity:Vec2=v2.zero()
    seen_time:number=0
    lost_time:number=0
    blocked_time:number=0

    alert_position?:Vec2
    alert_time:number=0
    hurt_time:number=0
    attacker?:Human
    enemies:number=0

    loot_target?:Loot|Obstacle
    loot_time:number=0
    ignored=new Map<number,number>()

    strafe_side:number=0
    strafe_time:number=0
    angle?:Vec2
    angle_time:number=0
    smoke_spot?:Vec2
    smoke_time:number=0

    time:number=0
    dt:number=0
    think_timer:number=random.float(0,0.3)

    focus:number=1
    private focus_timer:number=random.float(0,0.5)

    private clear_timer:number=0
    private aim_offset:Vec2=v2.zero()
    private aim_offset_goal:Vec2=v2.zero()
    private listening=new WeakSet<Human>()

    constructor(params:Partial<BasicHumanAIParams>={}){
        super()
        this.params={...BasicHumanAI.skill_level[5],...params}
        this.tree=BasicHumanTree()
        this.planner=MakeCombatPlanner()
    }

    get app():SimApplication{
        return this.human.app
    }
    get health():number{
        return this.human.health.value/this.human.health.max
    }
    get deadzone():SI_Deadzone|undefined{
        const dz=this.scene.gelo.name_id["deadzone"] as SI_Deadzone|undefined
        return dz&&dz.state!==DeadzoneState.Deenabled?dz:undefined
    }
    trait(name:HumanAITrait,low:number,neutral:number,high:number):number{
        return trait_value(this.params[name],low,neutral,high)
    }
    get retreat_at():number{
        return Math.min(this.params.retreat_at*this.trait("bravery",1.8,1,0.15),0.9)
    }
    get afraid():boolean{
        if(!this.target||this.params.bravery>=0.5||(this.params.retreat&&(this.consuming||this.find_heal()!==-1)))return false
        return this.health<this.trait("bravery",0.55,0,0)*(1+Math.max(this.enemies-this.group.allies.length-1,0)*0.6)
    }
    get holding():boolean{
        return !this.target_clear&&this.blocked_time<this.trait("aggression",5,0,0)
    }
    get greedy():boolean{
        return this.params.greed>0.7&&this.loot_target!==undefined
    }
    get target_distance():number{
        return v2.distance(this.human.position,this.target_position)
    }

    override on_human(human:Human){
        this.movement.reset()
        this.aim.look_to(human.input.rotation)
        this.weapon.reset()
        this.wander.reset()
        this.smoke_spot=undefined
        this.angle=undefined
        this.thrower.cancel()
        this.planner.stop(this)
        this.vision.clear()
        this.clear_target()
        this.ignored.clear()
        this.goal=""
        this.loot_target=undefined
        this.attacker=undefined
        this.alert_position=undefined
        this.alert_time=0
        this.hurt_time=0
        if(this.listening.has(human))return
        this.listening.add(human)
        human.on(human_events.damaged,(params:DamageParams)=>{
            if(this.conn?.ai===this&&this.conn.human===human)this.on_damaged(params)
        })
    }
    AI(dt:number){
        this.dt=dt
        this.time+=dt
        this.hurt_time-=dt
        this.alert_time-=dt
        this.aim.speed=this.params.turn_speed
        this.thrower.tick(dt)

        this.focus_timer-=dt
        if(this.focus_timer<=0){
            this.focus_timer=0.5
            this.update_focus()
        }
        this.think_timer-=dt
        if(this.think_timer<=0){
            this.think_timer=this.params.think_interval*random.float(0.8,1.2)*(4-this.focus*3)
            this.think()
        }
        this.danger.update(this,dt)
        this.update_target(dt)
        this.aim_offset=v2.lerp(this.aim_offset,this.aim_offset_goal,Numeric.dt_expo_inter(4,dt))

        this.input.use_weapon=false
        this.tree.tick(this)
        if(this.danger.dodge!==undefined)this.movement.move_dir(this.danger.dodge)
        this.weapon.update(this,dt)
        this.movement.update(this,dt)
        this.aim.update(this,dt)
    }
    can(skill:HumanAISkill):boolean{
        return this.params[skill]&&this.focus>=(FocusSkills[skill]??0)
    }
    private update_focus(){
        this.focus=this.conn.priority_mode?1:0
        if(this.focus<1){
            for(const {human,connected,is_bot} of this.app.players.humans_conn.values()){
                if(!human||!connected||human.destroyed||(human.dead&&is_bot)||!this.vision.is_important_human(human))continue
                const near=Math.max(FocusNear,v2.len(human_view_size(human))+3)
                const far=Math.max(FocusFar,near*1.5)
                this.focus=Math.max(this.focus,Numeric.clamp((far-v2.distance(this.human.position,human.position))/(far-near),0,1))
            }
        }
        this.tick_interval=this.focus<LowFocus?LowFocusTicks:1
    }
    think(){
        this.vision.update(this.human,this.params.view)
        this.group.update(this.human,this.params.group,this.time)
        this.pick_target()
        this.pick_loot()
        this.aim_offset_goal=random.random_in_circle(this.params.aim_error)
        for(const [id,time] of this.ignored){
            if(time<=this.time)this.ignored.delete(id)
        }
    }
    think_soon(delay:number=this.params.think_interval*0.3){
        this.think_timer=Math.min(this.think_timer,delay)
    }
    set_goal(goal:string){
        if(goal===this.goal)return
        if(this.goal==="plan")this.planner.stop(this)
        this.goal=goal
        this.movement.stop()
    }

    nearby(radius:number):SimObject[]{
        return this.scene.cells.collider_get_objects(new CircleCollider2D(this.human.position,radius),this.human.layer) as SimObject[]
    }
    can_target(h:Human):boolean{
        return h!==this.human&&!h.dead&&!h.destroyed&&h.layer===this.human.layer&&!this.scene.mode.is_ally(this.human,h)
    }
    on_damaged(params:DamageParams){
        const owner=params.owner as Human|undefined
        if(!owner||owner===this.human||!(owner.position)||owner.inventory===undefined||!this.can_target(owner))return
        this.attacker=owner
        this.hurt_time=3
        const distance=Math.min(v2.distance(this.human.position,owner.position),8)
        this.set_alert(v2.lookTo(this.human.position,owner.position)+random.float(-0.25,0.25),distance)
        this.think_soon()
    }
    on_shot_heard(dir:number){
        if(this.alert_time<=0)this.set_alert(dir+random.float(-0.3,0.3),this.trait("curiosity",8,8,14),this.trait("curiosity",0,3,7))
    }
    private set_alert(dir:number,distance:number,time:number=3){
        this.alert_position=v2.add(this.human.position,v2.from_RadAngle(dir,distance))
        this.alert_time=time
    }

    clear_target(){
        this.target=undefined
        this.target_visible=false
        this.target_clear=false
        this.target_velocity=v2.zero()
        this.seen_time=0
        this.lost_time=0
        this.blocked_time=0
    }
    give_up_target(){
        if(!this.target)return
        this.ignored.set(this.target.id,this.time+4)
        this.clear_target()
        this.think_soon()
    }
    private update_clear(){
        this.clear_timer=0.1
        this.target_clear=this.target_visible&&!this.vision.shot_blocked(this.human.position,this.target_position)
    }
    private set_target(h:Human,position:Vec2){
        if(h!==this.target){
            this.clear_target()
            this.target=h
        }
        this.target_position=v2.clone(position)
    }
    private update_target(dt:number){
        if(!this.target)return
        if(!this.can_target(this.target)){
            this.clear_target()
            this.think_soon()
            return
        }
        if(this.target_visible&&!this.vision.on_screen(this.target.position))this.target_visible=false
        this.clear_timer-=dt
        if(this.target_visible){
            this.target_position=v2.clone(this.target.position)
            this.target_velocity=v2.lerp(this.target_velocity,this.target.velocity,Numeric.dt_expo_inter(1/Math.max(this.params.reaction,0.05),dt))
            this.seen_time+=dt
            this.lost_time=0
        }else{
            this.lost_time+=dt
            this.target_clear=false
            if(this.lost_time>0.6)this.seen_time=0
            if(this.lost_time>this.params.memory*this.trait("aggression",0.6,1,1.6))this.clear_target()
        }
        if(this.target_visible&&this.clear_timer<=0)this.update_clear()
        this.blocked_time=this.target_clear?0:this.blocked_time+dt
    }
    private pick_target(){
        if(!this.params.fight){
            this.clear_target()
            return
        }
        const human=this.human
        let best:Human|undefined
        let best_score=Infinity
        this.enemies=0
        const knocked=this.group.knocked
        for(const h of this.vision.humans){
            if(!this.can_target(h)||!this.vision.visible(h.position))continue
            if(!h.knocked)this.enemies++
            this.group.report(h)
            let score=v2.distance(human.position,h.position)-(1-h.health.value/h.health.max)*3
            const clear=!this.vision.shot_blocked(human.position,h.position)
            if(!clear&&this.ignored.has(h.id))continue
            if(!clear)score+=4
            if(h.knocked)score+=6
            if(h===this.target)score-=2
            if(h===this.attacker&&this.hurt_time>0)score-=3
            if(this.group.allies.length>0&&this.group.is_reported(h,1))score-=1.5*this.trait("teamwork",0,1,3)
            if(knocked&&v2.distance(knocked.position,h.position)<6)score-=this.trait("teamwork",0,0,4)
            if(score<best_score){
                best=h
                best_score=score
            }
        }
        if(best){
            this.set_target(best,best.position)
            this.target_visible=true
            this.update_clear()
            return
        }
        this.target_visible=false
        if(this.target)return
        const report=this.group.nearest_report(human.position,14*this.trait("teamwork",0.3,1,1.6))
        if(report&&this.can_target(report.human))this.set_target(report.human,report.position)
    }

    has_gun():boolean{
        return this.weapon.has_gun(this.human)
    }
    target_armed():boolean{
        return this.target_visible&&this.target!==undefined&&this.weapon.gun(this.target)!==undefined
    }
    is_better_gun(def:GameItem):boolean{
        if(!this.params.choose_weapon||def.item_type!==GameItemType.gun)return false
        const inv=this.human.inventory
        const worst=this.worst_gun()
        if(!worst||worst.def===def||!worst.droppable)return false
        const ammo=inv.amount((def as GunDef).ammo_type)>0||inv.infinity_ammo
        const score=gun_score(def as GunDef,LootDistance)*(ammo?1.2:1)
        return score>gun_score(worst.def,LootDistance)*(this.weapon.usable(this.human,worst)?1:0.2)*this.trait("greed",2.4,BetterGunRatio,1.1)
    }
    worst_gun():GunItem|undefined{
        let ret:GunItem|undefined
        for(const s of this.human.inventory.hand_slots){
            if(s.item instanceof GunItem&&(!ret||gun_score(s.item.def,LootDistance)<gun_score(ret.def,LootDistance)))ret=s.item
        }
        return ret
    }
    is_useful(def:GameItem):boolean{
        const inv=this.human.inventory
        if(def.item_type===GameItemType.consumible||def.item_type===GameItemType.grenade){
            return inv.item_slots.some((s)=>s.empty||(s.item?.def===def&&s.count<inv.item_limit(def,s.group)))
        }
        return inv.can_auto_take(def)||this.is_better_gun(def)
    }
    private loot_value(l:Loot):number{
        const def=l.loot_data.item
        if(!this.is_useful(def))return 0
        switch(def.item_type){
            case GameItemType.gun:
                return this.has_gun()?14:24
            case GameItemType.ammo:{
                if(!this.params.choose_weapon)return 9
                const used=this.human.inventory.hand_slots.some((s)=>s.item instanceof GunItem&&s.item.def.ammo_type===def.id_string)
                return used?13:5
            }
            default:
                return 12
        }
    }
    private pick_loot(){
        if(!this.params.loot){
            this.loot_target=undefined
            return
        }
        const old=this.loot_target
        let best:Loot|Obstacle|undefined
        let best_score=0
        const consider=(o:Loot|Obstacle,value:number)=>{
            if(value<=0||o.destroyed||this.ignored.has(o.id))return
            const score=value-v2.distance(this.human.position,o.position)*this.trait("greed",3,1,0.4)+(o===old?3:0)
            if(score>best_score&&this.vision.visible(o.position)){
                best=o
                best_score=score
            }
        }
        for(const l of this.vision.loots)consider(l,this.loot_value(l))
        for(const o of this.vision.obstacles){
            if(o.health&&!o.health.dead&&o.loot.length>0&&(o.def.resistence??0)<=0)consider(o,10)
        }
        if(best!==old)this.loot_time=0
        this.loot_target=best
    }
    ignore(o:SimObject,time:number=15){
        this.ignored.set(o.id,this.time+time)
        if((this.loot_target as unknown)===o)this.loot_target=undefined
        this.think_soon()
    }

    find_heal():number{
        const items=this.human.inventory.item_slots
        const missing=this.human.health.max-this.human.health.value
        let best=-1
        let best_score=0
        items.forEach((s,i)=>{
            const item=s.item
            if(s.empty||!(item instanceof ConsumibleItem)||!item.can_consume())return
            const amount=heal_amount(item.def)
            if(amount<=0)return
            const score=Math.min(amount,missing)/Math.max(item.def.consuming.type===0?item.def.consuming.use_delay:1,0.5)
            if(score>best_score){
                best=i
                best_score=score
            }
        })
        return best
    }
    get consuming():boolean{
        return this.human.actions.current_action instanceof ConsumingAction
    }
    use_heal():boolean{
        if(this.consuming)return true
        const slot=this.find_heal()
        if(slot===-1)return false
        if(!this.human.actions.current_action)this.input.actions.push({type:InputActionType.use_item,slot})
        return true
    }

    aim_at_target(){
        const human=this.human
        const distance=this.target_distance
        const gun=this.weapon.gun(human)
        let position=this.target_position
        if(gun&&this.target_visible){
            const time=distance/(gun.def.bullet?.def.speed??30)
            position=v2.add(position,v2.scale(this.target_velocity,time*this.params.aim_lead))
        }
        const settle=Numeric.clamp(1.4-this.seen_time*0.35,0.6,1.4)
        const error=Numeric.clamp(distance/8,0.1,1.5)*settle
        this.aim.look_at(human,v2.add(position,v2.scale(this.aim_offset,error)))
    }
    get ready():boolean{
        return this.target_clear&&this.seen_time>=this.params.reaction
    }
    shoot():boolean{
        const distance=this.target_distance
        const holding=this.weapon.hold_gun(this,distance)
        this.aim_at_target()
        const gun=this.weapon.gun(this.human)
        if(!holding||!gun||!this.ready||distance>gun_range(gun.def))return false
        const tolerance=Math.atan2(human_radius(this.target!),Math.max(distance,0.5))+0.04
        if(Math.abs(this.aim.delta(this))<tolerance)this.weapon.fire(this)
        return true
    }
    strike(){
        const target=this.target!
        const human=this.human
        this.weapon.hold_melee(this)
        this.aim_at_target()
        const melee=this.weapon.melee(human)
        if(!melee)return
        const distance=v2.distance(human.position,this.target_position)
        const reach=melee.def.offset.x+melee.def.radius+human_radius(target)
        if(distance>reach*0.7)this.movement.move_to(this.target_position,reach*0.6)
        else this.movement.stop()
        if(this.ready&&distance<=reach)this.weapon.fire(this)
    }
    look_forward(){
        if(this.input.movement.scale>0)this.aim.look_to(this.input.movement.dir)
    }
    can_hit(o:Obstacle):boolean{
        const melee=this.weapon.melee(this.human)
        return melee instanceof MeleeItem&&o.collider.colliding_with(new CircleCollider2D(
            v2.add_rotate_RadAngle(this.human.position,melee.def.offset,this.human.rotation),melee.def.radius*0.8
        ))
    }
}

export function heal_amount(def:ConsumibleDef):number{
    if(def.consuming.type!==0)return 0
    let ret=0
    for(const e of def.consuming.side_effects){
        if(e.type===SideEffectType.Heal&&e.health!==undefined)ret+=e.health.amount
    }
    return ret
}
