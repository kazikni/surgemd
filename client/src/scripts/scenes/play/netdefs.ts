import { object_instance_type } from "common/scripts/others/constants.ts";
import { Loot } from "../../instances/objects/loot.ts";
import { Human } from "../../instances/objects/human/human.ts";
import { Bullet } from "../../instances/objects/projectile/bullet.ts";
import { Explosion } from "../../instances/objects/projectile/explosion.ts";
import { Grenade } from "../../instances/objects/projectile/grenade.ts";
import { Decal } from "../../instances/objects/decal.ts";
import { SyncedParticle } from "../../instances/objects/synced_particle.ts";
import { type PlaySceneDefs } from "./scene.ts";
import { DamageSplash } from "../../instances/objects/damage_splash.ts";
import { Plane } from "../../instances/objects/air/plane.ts";
import { Parachute } from "../../instances/objects/air/parachute.ts";
import { Obstacle } from "../../instances/objects/static_body/obstacle.ts";
import { Walls } from "../../instances/objects/static_body/walls.ts";
import { Building } from "../../instances/objects/static_body/building.ts";


export const net_scene_defs:PlaySceneDefs={
    objects:{
        [object_instance_type.loot]:()=>new Loot(),
        [object_instance_type.obstacle]:()=>new Obstacle(),
        [object_instance_type.human]:()=>new Human(),
        [object_instance_type.bullet]:()=>new Bullet(),
        [object_instance_type.explosion]:()=>new Explosion(),
        [object_instance_type.grenade]:()=>new Grenade(),
        [object_instance_type.decal]:()=>new Decal(),
        [object_instance_type.damage_splash]:()=>new DamageSplash(),
        [object_instance_type.synced_particle]:()=>new SyncedParticle(),
        [object_instance_type.plane]:()=>new Plane(),
        [object_instance_type.parachute]:()=>new Parachute(),
        [object_instance_type.wall]:()=>new Walls(),
        [object_instance_type.building]:()=>new Building(),
    },
    gelo:{
        
    }
}
