import { CircleCollider2D, default_objects2d_components, OverlapCollision2D, random, Stream, v2, v2m, Vec2 } from "common/engine/core.ts";
import { GameConstants, ObjectType, LootData, object_instance_type, HumanAnimationType } from "common/scripts/others/constants.ts";
import { decode_loot_data, encode_loot_data } from "common/scripts/others/functions.ts";
import { Floors, FloorType } from "common/scripts/others/terrain.ts";
import { SimObject } from "../../main/base.ts";
import { type Human } from "./human/human.ts";
import { StaticBody } from "./static_body/static_body.ts";

export class Loot extends SimObject{
    loot_data!:LootData
    old_position=v2(-1,-1)
    velocity:Vec2=v2.zero()
    current_floor:FloorType=FloorType.Water

    collision_collider:CircleCollider2D=new CircleCollider2D(v2.zero(),0)

    pickup_block?:{id:number,delay:number}

    declare physics_timer:number
    declare physics_unfreeze:()=>void

    constructor(){
        super()
        this.object_type=ObjectType.Loot
        this.instance_type=object_instance_type.loot
        this.add_component(default_objects2d_components.physical)
    }

    push(speed:number,direction:number){
        v2m.add(this.velocity,this.velocity,v2.from_RadAngle(direction,speed))
        this.physics_unfreeze()
    }
    set_loot_data(data:LootData){
        this.loot_data=data
        this.base_collider=new CircleCollider2D(v2(0,0),GameConstants.loot.main_radius[data.item.item_type!]??0.5)
        this.collision_collider.radius=GameConstants.loot.collision_radius[data.item.item_type!]??0.5
        this.collision_collider.position=this.position
    }

    on_create(args:{data?:LootData,position?:{x:number,y:number}}={}){
        if(args.position)this.position=args.position
        if(args.data)this.set_loot_data(args.data)
        this.physics_unfreeze()
        this.manager.unfreeze_objects(this.collider,this.layer)
    }

    on_collided(obj:SimObject,dt:number){
        if(obj.object_type===ObjectType.StaticBody){
            if((obj as StaticBody).physical.stairs)for(const s of (obj as StaticBody).physical.stairs!){
                if(s.collider.colliding_with(this.collider)){
                    this.manager.set_layer(this,obj.layer+s.dest_layer)
                    return
                }
            }
            if((obj as unknown as StaticBody).physical.no_collision)return
            const collisions:OverlapCollision2D[]=this.collision_collider.overlap_collisions(obj.collider)
            for(const col of collisions){
                this.position=v2.sub(this.position,v2.scale(col.dir,col.pen))
            }
        }else if(obj.object_type===ObjectType.Loot){
            const col=this.collider.overlap_collision((obj as Loot).collider)
            if(!col)return
            (obj as Loot).physics_unfreeze()
            const pen=col.pen*dt
            const dir=col.pen<=0.00001?v2.random(-1,1):col.dir
            v2m.sub(this.velocity,this.velocity,v2.scale(dir,pen*3))
            this.position=v2.sub(this.position,v2.scale(dir,pen*2.5))
        }
    }

    on_physics_tick(dt:number){
        if(this.pickup_block){
            this.pickup_block.delay-=dt
            if(this.pickup_block.delay<=0)delete this.pickup_block
            this.physics_unfreeze()
        }
        if(this.current_floor===FloorType.Water){
            for(const river of this.scene.map.rivers){
                if(!river.get_point_inside(this.position)?.push)continue
                const point=river.get_closest_point(this.position)
                if(point){
                    v2m.add(this.velocity,this.velocity,v2.scale(point.direction,point.push_force*(this.scene.ambient?.get_river_force?.()??1)*dt))
                    this.physics_unfreeze()
                }
                break
            }
        }
        for(const obj of this.manager.cells.collider_get_objects(this.collider,this.layer) as SimObject[]){
            if(obj.id!==this.id)this.on_collided(obj,dt)
        }
        const floor=Floors[this.current_floor]
        const pos=v2.add(this.position,v2.scale(this.velocity,floor.speed_mult*dt))
        v2m.scale(this.velocity,this.velocity,1/(1+dt*2.5*floor.traction))
        this.position=this.scene.map.clamp_collider(pos,this.base_collider)
        if(v2.distance(this.position,this.old_position)>0.001){
            this.physics_unfreeze()
            this.old_position=v2.clone(this.position)
            this.current_floor=this.scene.map.terrain.get_floor_type(this.position,this.layer,this.scene.map.default_floor)
            this.set_dirty_part()
        }
    }

    can_interact(user:Human):boolean{
        return !this.destroyed&&this.loot_data.count>0&&user.collider.colliding_with(this.collider)&&(!this.pickup_block||this.pickup_block.id!==user.id)
    }
    auto_interact(user:Human):boolean{
        return user.inventory.can_auto_take(this.loot_data.item)
    }
    on_interact(user:Human){
        const data=this.loot_data
        
        const remaining=user.inventory.give_item(data.item,data.count,false,{ammo:data.ammo,skin:data.skin},this.position,this.layer)
        for(const l of data.aditional??[]){
            const remaining=user.inventory.give_loot(l,true,this.position,this.layer)
            if(l.count!==remaining||l.count===Infinity)user.animations.push({type:HumanAnimationType.Pickup,item:this.app.definitions.game_items.keysString[l.item.id_string]})
        }
        
        data.aditional=undefined
        if(data.count!==remaining){
            user.animations.push({type:HumanAnimationType.Pickup,item:this.app.definitions.game_items.keysString[data.item.id_string]})
            if(remaining>0){
                this.push(random.float(0.5,1),random.rad())
                data.count=remaining
                this.is_new=true
                this.set_dirty_full()
            }else {
                this.destroy()
            }
        }
    }

    on_encode_net(stream:Stream,full:boolean){
        stream.write_pos2(this.position)
        if(full)encode_loot_data(this.app.definitions,this.loot_data,stream)
    }
    on_encode_checkpoint(stream:Stream){
        stream.write_pos2(this.position).write_pos2(this.velocity)
        encode_loot_data(this.app.definitions,this.loot_data,stream)
    }
    on_decode_checkpoint(stream:Stream){
        this.position=stream.read_pos2()
        this.velocity=stream.read_pos2()
        this.set_loot_data(decode_loot_data(this.app.definitions,stream))
        this.physics_unfreeze()
    }
}
