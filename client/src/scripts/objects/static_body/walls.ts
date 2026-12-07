import { Angle, ColliderGroup2D, ColorM, Orientation, Stream, Vec2 } from "common/engine/core.ts";
import { WallShape2D } from "common/engine/web.ts";
import { HitParticlesDef, HitSoundsDef } from "common/scripts/definitions/utils.ts";
import { object_instance_type, zIndexes } from "common/scripts/others/constants.ts";
import { StaticBody } from "./static_body.ts";

export class Walls extends StaticBody{
    side:Orientation=0
    wall:WallShape2D

    constructor(){
        super()
        this.instance_type=object_instance_type.wall
        this.wall=new WallShape2D()
    }

    on_create(){
        this.scene.camera.add_object(this.wall)
    }
    on_destroy(){
        this.wall.destroy()
    }
    on_layer_set(){
        this.wall.layer=this.layer
    }

    set_wall(positions:Vec2[][],tint:number,width:number=0.3,stroke_width:number=0.1,hit_sounds?:HitSoundsDef,hit_particles?:HitParticlesDef){
        this.wall.position=this.position
        this.wall.rotation=Angle.side2rad(this.side)
        this.wall.fill_color=ColorM.number(tint)
        this.wall.stroke_color=ColorM.mult_hsv(this.wall.fill_color,1.05,undefined,0.55)
        this.wall.zIndex=zIndexes.BuildingsWalls1
        this.wall.set_wall(positions,width,stroke_width)

        this.assets={particles:{images:[]},sounds:{}}
        if(hit_sounds)this.set_hit_sounds_def(hit_sounds)
        if(hit_particles)this.set_hit_particles_def("wall",0,hit_particles)

        this.physical.collider=new ColliderGroup2D(...ColliderGroup2D.walls(positions,width))
        this.base_collider=this.physical.collider.transform(undefined,undefined,undefined,this.side)
    }

    on_decode_net(stream:Stream,full:boolean){
        const [dirty]=stream.read_boolean_group()
        if(!(dirty||full))return
        const [no_collision,no_projectiles_collision,passable_by_projectiles]=stream.read_boolean_group()
        this.physical.no_collision=no_collision
        this.physical.no_projectiles_collision=no_projectiles_collision
        this.physical.passable_by_projectiles=passable_by_projectiles
        this.position=stream.read_pos2()
        this.side=stream.read_uint8() as Orientation

        const positions=stream.read_array(()=>stream.read_array(()=>stream.read_pos2(),2),1)
        const assets=stream.read_any(4,4) as {sounds?:HitSoundsDef,particles?:HitParticlesDef}|undefined
        const width=stream.read_float32()
        const stroke_width=stream.read_float32()
        const tint=stream.read_uint32()

        this.set_wall(positions,tint,width,stroke_width,assets?.sounds,assets?.particles)
    }
}
