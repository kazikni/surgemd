import { Angle, Collider2D, Color, ColorM, ease, NullCollider2D, Orientation, random, Stream, Tween, v2 } from "common/engine/core.ts";
import { ABParticle2D, Container2DObject, Graphics2D, Sprite2D } from "common/engine/web.ts";
import { BuildingCeilingDef, BuildingDef } from "common/scripts/definitions/objects/buildings_base.ts";
import { object_instance_type, zIndexes } from "common/scripts/others/constants.ts";
import { BelowTarget, StaticBody } from "./static_body.ts";

export class BuildingCeiling implements BelowTarget{
    parent:Building
    def:BuildingCeilingDef
    alpha_tween?:Tween<Color>
    alive:boolean=true
    below:boolean=false
    collider:Collider2D
    sprite:Sprite2D
    constructor(parent:Building,def:BuildingCeilingDef,collider:Collider2D,sprite:Sprite2D){
        this.parent=parent
        this.def=def
        this.collider=collider
        this.sprite=sprite
    }
    can_below(col:Collider2D):boolean{
        return !this.def.below?.deenabled&&this.alive&&col.colliding_with(this.collider)
    }
    set_below(below:boolean){
        if(this.below===below||this.def.below?.deenabled)return
        this.alpha_tween?.kill()
        this.below=below
        this.alpha_tween=this.parent.app.clock.add_tween({
            duration:this.def.below?.duration??0.5,
            target:this.sprite.tint,
            to:{
                a:below?(this.def.below?.alpha??0):255,
            }
        })
    }
    set_alive(alive:boolean,effects:boolean){
        if(this.alive===alive)return
        this.alive=alive
        if(!alive&&this.def.destroy){
            this.sprite.set_frame({
                ...this.def.destroy.frame,
                zIndex:zIndexes.DeadCeilings,
                tint:this.def.destroy.frame.tint??0xffffff,
                alpha:255,
            },this.parent.app.resources)
            this.alpha_tween?.kill()
            this.below=false
            if(effects)this.break()
        }else if(alive){
            this.sprite.set_frame({
                image:this.def.frame.image,
                zIndex:this.def.frame.zIndex??zIndexes.BuildingsCeiling,
                tint:this.def.frame.tint??0xffffff,
                alpha:255,
            },this.parent.app.resources)
        }
    }
    break(){
        if(!this.def.destroy)return
        const app=this.parent.app
        if(this.def.destroy.sound){
            app.sounds.play(app.resources.get_sound(this.def.destroy.sound),{
                position:this.parent.position,
                max_distance:40,
                delay:0.25,
                bus:"objects",
                reverbs:this.parent.scene.get_reverb(this.parent.layer)
            })
        }
        const particles=this.def.destroy.particles
        if(particles){
            const frame={hotspot:v2.half_one,...particles}
            const tint=ColorM.number(frame.tint??0xffffff)
            const dest_tint=ColorM.mult_rgba(tint,1,1,1,0)
            for(let j=0;j<particles.count;j++){
                const angle=random.rad()
                const scale=particles.scale_variation?random.random1(particles.scale_variation):(frame.scale??1)
                this.parent.scene.particles.add_particle(new ABParticle2D({
                    frame:{...frame,layer:this.parent.layer},
                    position:this.collider.random_point(),
                    speed:particles.speed?random.random1(particles.speed):0.2,
                    angle,
                    direction:random.rad(),
                    life_time:1,
                    zIndex:zIndexes.Particles,
                    scale,
                    tint,
                    to:{
                        speed:0,
                        scale:scale*0.4,
                        angle:angle+random.neg_float(0.1,4),
                        tint:dest_tint,
                        tint_ease:ease.quarticIn
                    }
                }))
            }
        }
    }
}

export class Building extends StaticBody{
    def!:BuildingDef
    side:Orientation=0

    objects:Container2DObject[]=[]
    ceilings:BuildingCeiling[]=[]

    constructor(){
        super()
        this.instance_type=object_instance_type.building
        this.physical.collider=new NullCollider2D(v2.zero())
    }
    on_destroy(){
        for(const o of this.objects)o.destroy()
        this.objects.length=0
    }

    set_definition(def:BuildingDef){
        if(this.def)return
        this.def=def
        const rot=Angle.side2rad(this.side)
        const pos=(p?:{x:number,y:number})=>p?v2.add_with_orientation(this.position,p,this.side):v2.clone(this.position)

        if(def.collider)this.physical.collider=def.collider
        this.base_collider=this.physical.collider.transform(undefined,undefined,undefined,this.side)
        if(def.is_ghost){
            this.physical.no_collision=true
            this.physical.no_projectiles_collision=true
        }else{
            this.physical.no_collision=def.no_collisions??false
            this.physical.no_projectiles_collision=def.no_projectiles_collision??false
        }
        this.physical.reflect_projectiles=def.reflect_bullets??false

        for(const f of def.floor_image??[]){
            const sprite=new Sprite2D()
            sprite.hotspot=v2.half_one
            sprite.scale=v2(2,2)
            sprite.zIndex=zIndexes.BuildingsFloor3
            sprite.set_frame({
                ...f,
                position:pos(f.position),
                rotation:rot+(f.rotation??0),
                layer:this.layer+(f.layer??0),
            },this.app.resources)
            this.scene.camera.add_object(sprite)
            this.objects.push(sprite)
            if(f.create_shadow){
                const shadow=this.scene.camera.lighting.create_shadow(sprite)
                if(shadow)this.objects.push(shadow)
            }
        }
        for(const f of def.floor_smrf??[]){
            const gfx=new Graphics2D()
            gfx.initialize(this.scene.camera.ctx)
            gfx.zIndex=zIndexes.BuildingsFloor3
            gfx.transform_frame({
                ...f,
                position:pos(f.position),
                rotation:rot+(f.rotation??0),
                layer:this.layer+(f.layer??0),
            })
            gfx.ctx.clear()
            for(const cmd of f.content.commands)gfx.ctx.execute_command(cmd)
            gfx.ctx.lock()
            this.scene.camera.add_object(gfx)
            this.objects.push(gfx)
        }
        for(const c of def.ceiling??[]){
            const sprite=new Sprite2D()
            sprite.hotspot=v2.half_one
            sprite.scale=v2(2,2)
            sprite.set_frame({
                ...c.frame,
                position:pos(c.frame.position),
                rotation:rot+(c.frame.rotation??0),
                layer:this.layer+(c.frame.layer??0),
                zIndex:c.frame.zIndex??zIndexes.BuildingsCeiling,
                tint:c.frame.tint??0xffffff,
            },this.app.resources)
            this.scene.camera.add_object(sprite)
            this.objects.push(sprite)
            this.ceilings.push(new BuildingCeiling(this,c,c.collider.transform(this.position,undefined,undefined,this.side),sprite))
        }
        this.below_targets=this.ceilings

        this.assets={particles:{images:[]},sounds:{}}
        if(def.assets?.sounds)this.set_hit_sounds_def(def.assets.sounds)
        if(def.assets?.particles)this.set_hit_particles_def(def.id_string,0,def.assets.particles)
    }
    on_decode_net(stream:Stream,full:boolean){
        const [dirty]=stream.read_boolean_group()
        if(dirty||full){
            this.position=stream.read_pos2()
            this.side=stream.read_uint8() as Orientation
        }
        if(full){
            this.set_definition(this.app.definitions.buildings.getFromNumber(stream.read_uint16()))
        }
        const alive=stream.read_array(()=>stream.read_boolean_group()[0],1)
        for(let i=0;i<alive.length&&i<this.ceilings.length;i++){
            this.ceilings[i].set_alive(alive[i],!full)
        }
    }
}
