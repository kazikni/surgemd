import { CircleCollider2D, DeepPartial, Definition, FrameDef, FrameTransform, Collider2D, mergeDeep, type Model2D, RectCollider2D, RotationMode, v2, Vec2, WeightDefinition, TDType, tdm, FrameTransformTD, FrameTD, TD } from "../../../engine/core.ts";
import { LootTable, Spawn, SpawnMode, zIndexes } from "../../others/constants.ts";
import { type GunDef } from "../items/guns.ts";
import { GameObjectDefinitionType, GameObjectDefTD, hit_sounds, HitParticlesDef, HitSoundsDef, PerspetiveSizes } from "../utils.ts";
import { DecalInstanceDef } from "./decals.ts";
export const ObstacleTD:TD={
    type: TDType.object,
    content: [
        ...GameObjectDefTD,

        // Life
        { name: "health", content: tdm.float32_onu },
        { name: "imortal", content: tdm.boolean },
        { name: "resistence", content: tdm.float32_onu },

        // Collision
        { name: "collider", content: tdm.any },
        { name: "spawnCollider", content: tdm.any },
        {
            name: "below",
            content: {type:TDType.onu,content:{
                type: TDType.object,
                content: [
                    { name: "collider", content: tdm.any },
                    { name: "duration", content: tdm.float32_onu },
                    { name: "alpha", content: tdm.float32 },
                ]
            }}
        },

        { name: "no_collision", content: tdm.boolean },
        { name: "no_pathfinding_collision", content: tdm.boolean },
        { name: "no_spawn_collision", content: tdm.boolean },
        { name: "no_projectiles_collision", content: tdm.boolean },
        { name: "keep_collision_on_die", content: tdm.boolean },
        { name: "passable_by_bullets", content: tdm.boolean },

        { name: "invisible_on_map", content: tdm.boolean },

        {
            name: "scale",
            content: {type:TDType.onu,content:{
                type: TDType.object,
                content: [
                    { name: "min", content: tdm.float32_onu },
                    { name: "max", content: tdm.float32_onu },
                    { name: "destroy", content: tdm.float32_onu },
                ]
            }}
        },

        {
            name: "world_shadow",
            content: {type:TDType.onu,content:{
                type: TDType.object,
                content: [
                    { name: "disabled", content: tdm.boolean },
                    { name: "model", content: tdm.any },
                    { name: "collider", content: tdm.any },
                ]
            }}
        },

        {
            name: "assets",
            content: {type:TDType.onu,content:{
                type: TDType.object,
                content: [
                    {
                        name: "aditional_sprites",
                        content: {
                            type: TDType.array,
                            len_bytes: 1,
                            content: FrameTD
                        }
                    },
                    {
                        name: "frame",
                        content: {type:TDType.onu,content:{
                            type: TDType.object,
                            content: [
                                { name: "base", content: tdm.string1_onu },
                                { name: "dead", content: tdm.string1_onu },
                                { name: "transform", content: {type:TDType.onu,content:FrameTransformTD} },
                                { name: "dead_transform", content: {type:TDType.onu,content:FrameTransformTD} },
                                { name: "variations", content: tdm.any },
                                { name: "tint_variations", content: tdm.any },
                                { name: "sprite_variations", content: tdm.boolean },
                                { name: "biome_skins", content: tdm.any },
                            ]
                        }}
                    },

                    { name: "sounds", content: tdm.any },
                    { name: "particles", content: tdm.any },
                ]
            }}
        },

        {
            name: "zIndex",
            content: {type:TDType.onu,content:{
                type: TDType.object,
                content: [
                    { name: "base", content: tdm.float32_onu },
                    { name: "dead", content: tdm.float32_onu },
                ]
            }}
        },

        { name: "rotation_mode", content: tdm.uint8_onu },

        { name: "onDestroyExplosion", content: tdm.string1_onu },

        { name: "decal", content: tdm.any },
        { name: "loot_table", content: tdm.any },

        { name: "interactDestroy", content: tdm.boolean },
        { name: "reflect_bullets", content: tdm.boolean },

        { name: "spawnMode", content: tdm.any },

        { name: "height", content: tdm.uint8_onu },

        { name: "expanded_behavior", content: tdm.any },
        { name: "stair_data", content: tdm.any },
    ]
}
export interface ObstacleBehaviorDoor{
    type:0,
    open_delay?:number
    cant_close?:boolean
    open_duration:number
    offset:number

    open_sound?:string
    close_sound?:string
}
export interface ObstacleBehaviorPlaySound{
    type:1
    duration:number
    click_sound:string
    delay:number
}
export interface ObstacleBehaviorScalable{
    type:2
    floor_walk:number
    action_time:number
    interact_side:{pos:Vec2,rot?:number,dest_rot?:number,dest_pos?:Vec2}[]
}
export interface ObstacleBehaviorTransformInto{
    type:3,
    obstacles:(WeightDefinition&{id:string})[]
    give_item?:LootTable
    sprites?:Record<number,FrameDef>
    first_particles?:{
        frame:FrameDef
        delay:number
        count:number
    }[]
    transform_particles?:{
        frame:FrameDef
        delay:number
        count:number
    }[]
    delay?:number
    sound?:string
}
export interface ObstacleBehaviorPress{
    type:4
    pressed_frame?:FrameDef
    press_sound?:string
}
export interface ObstacleBehaviorPickup{
    type:5
    loot:LootTable
}
export interface ObstacleDef extends Definition{
    def_type?:GameObjectDefinitionType.obstacle
    name?:string
    tname?:string

    // Life
    health?:number
    imortal?:boolean
    resistence?:number

    //Collisions
    collider?:Collider2D
    spawnCollider?:Collider2D
    below?:{
        collider?:Collider2D
        duration?:number
        alpha:number
    }
    no_collision?:boolean
    no_spawn_collision?:boolean
    no_pathfinding_collision?:boolean
    keep_collision_on_die?:boolean
    passable_by_bullets?:boolean
    no_projectiles_collision?:boolean

    invisible_on_map?:boolean
    scale?:{
        min?:number
        max?:number
        destroy?:number
    }
    world_shadow?:{
        disabled?:boolean
        model?:Model2D
        collider?:Collider2D
    }

    assets?:{
        aditional_sprites?:FrameDef[]
        frame?:{
            base?:string
            dead?:string
            transform?:FrameTransform
            dead_transform?:FrameTransform
            variations?:number
            tint_variations?:number[]
            sprite_variations?:boolean
            biome_skins?:string[]
        }
        sounds?:HitSoundsDef
        particles?:HitParticlesDef
    }
    zIndex?:{
        base?:number
        dead?:number
    }
    rotation_mode?:number

    onDestroyExplosion?:string

    decal?:DecalInstanceDef
    loot_table?:LootTable

    interactDestroy?:boolean
    reflect_bullets?:boolean

    spawnMode?:SpawnMode

    height?:0|1|2 // 0 = Invisible | 1 = Mayble | 2 = All
    parallax?:number

    expanded_behavior?:(ObstacleBehaviorDoor|ObstacleBehaviorPlaySound|ObstacleBehaviorScalable|ObstacleBehaviorTransformInto|ObstacleBehaviorPress|ObstacleBehaviorPickup)

    stair_data?:{
        collider:Collider2D
    }[]
}
export const obstacles_factory={
    gun_mount(weapon?:GunDef,settings:{
        o?:DeepPartial<ObstacleDef>
        id?:string
        tint?:number
        empty?:string
    }={}){
        const tint=settings.tint===undefined?0x583b08:settings.tint
        return mergeDeep({id_string:settings.id??((weapon?.id_string??"")+"_mount")},{
            health:65,
            height:1,
            collider:new RectCollider2D(v2(-0.65,-0.15),v2(0.65,0.15)),
            scale:{
                destroy:0.8
            },
            assets:{
                frame:{
                    base:"gun_mount",
                    transform:{
                        tint,
                    },
                    dead:"wood_residue_2x1",
                    dead_transform:{
                        rotation:Math.PI,
                        scale:1
                    },
                },
                particles:{
                    particle:"plank_particle",
                    tint
                },
                sounds:hit_sounds.wood,
            },
            rotation_mode:RotationMode.limited,
        },weapon===undefined?{}:{
            assets:{
                aditional_sprites:[{
                    ...weapon.rig_image,
                    image:weapon.assets?.world??weapon.id_string+"_world",
                    tint:weapon.assets?.world_tint,
                    hotspot:v2.half_one,
                    scale:2,
                    zIndex:1,
                    position:v2.zero()
                }],
            },
            /*expanded_behavior:{
                type:3,
                obstacles:[{id:settings.empty??"",weight:1}],
                give_item:[{
                    weight:1,
                    item:weapon.id_string
                }],
            },*/
            loot_table:[{
                weight:1,
                item:weapon.id_string
            }],
        },settings.o??{})
    },
    rock(id:string,settings:{
        tint?:number,
        collider?:Collider2D,
        spawn_collider?:Collider2D,
        o?:DeepPartial<ObstacleDef>
    }={}):ObstacleDef{
        return mergeDeep({id_string:id},{
            health:220,
            collider:settings.collider??new CircleCollider2D(v2(0,0),0.84),
            spawnCollider:settings.spawn_collider,
            scale:{
                destroy:0.6,
            },
            assets:{
                particles:{
                    particle:"rock_particle",
                    tint:settings.tint,
                    variations:2,
                },
                frame:{
                    base:"rock",
                    dead:"rock_dead",
                    transform:{
                        tint:settings.tint,
                    },
                    variations:2
                },
                sounds:hit_sounds.rock
            },
            rotation_mode:RotationMode.full,
            spawnMode:Spawn.grass,
            height:1,
            parallax:PerspetiveSizes.medium,
        },settings.o??{})
    },
    bush(id:string,settings:{
        tint?:number,
        collider?:Collider2D,
        o?:DeepPartial<ObstacleDef>
    }={}):ObstacleDef{
        return mergeDeep({id_string:id},{
            health:90,
            collider:settings.collider??new CircleCollider2D(v2(0,0),0.8),
            no_collision:true,
            passable_by_bullets:true,
            scale:{
                min:1,
                max:1.2,
            },
            assets:{
                particles:{
                    particle:"leaf_1_particle",
                    tint:0x0e5c00,
                    variations:1
                },
                sounds:hit_sounds.bush
            },
            zIndex:{
                base:zIndexes.Obstacles3
            },
            rotation_mode:RotationMode.full,
            spawnMode:Spawn.grass,
            below:{
                alpha:30
            },
            parallax:PerspetiveSizes.medium,
            height:2
        },settings.o??{})
    },
    box(id:string,settings:{
        o?:DeepPartial<ObstacleDef>,
    }={}):ObstacleDef{
        return mergeDeep({id_string:id},{
            health:35,
            collider:new RectCollider2D(v2(-0.35,-0.35),v2(0.35,0.35)),
            scale:{
                destroy:0.8,
            },
            rotation_mode:RotationMode.null,
            loot_table:id,
            assets:{
                frame:{
                    dead:"box_dead",
                },
                particles:{
                    particle:"tissue_particle",
                    tint:0xda946d,
                },
                sounds:hit_sounds.tissue
            },
            height:1,
            parallax:PerspetiveSizes.tiny,
        },settings.o??{})
    },
    crate(id:string,settings:{
        o?:DeepPartial<ObstacleDef>,
    }={}):ObstacleDef{
        return mergeDeep({id_string:id},{
            health:70,
            collider:new RectCollider2D(v2(-0.71,-0.71),v2(0.71,0.71)),
            scale:{
                destroy:0.6,
            },
            rotation_mode:RotationMode.null,
            loot_table:id,
            assets:{
                frame:{
                    dead:"wood_residue_1x1",
                    dead_transform:{
                        tint:0x5f3d07,
                        scale:2.3,
                    }
                }
            },
            parallax:PerspetiveSizes.medium,
            height:1,
        },settings.o??{})
    },
    chest(id:string,settings:{
        o?:DeepPartial<ObstacleDef>,
    }={}):ObstacleDef{
        return mergeDeep({id_string:id},{
            health:110,
            collider:new RectCollider2D(v2(-0.52,-0.83),v2(0.52,0.83)),
            scale:{
                destroy:0.85,
            },
            rotation_mode:RotationMode.limited,
            loot_table:id,
            height:1,
            parallax:PerspetiveSizes.medium,
        },settings.o??{})
    },
    button(id:string,settings:{
        o?:DeepPartial<ObstacleDef>,
    }={}){
        return mergeDeep({id_string:id},{
            health:1,
            expanded_behavior:{
                type:4,
                press_sound:"button_press_1",
                pressed_frame:{
                    image:id+"_pressed"
                }
            },
            imortal:true,
            reflect_bullets:true,
            no_pathfinding_collision:true,
            collider:new RectCollider2D(v2(0,-0.2),v2(0.17,0.2)),
            scale:{
                destroy:0.75,
            },
            assets:{
                frame:{
                    transform:{hotspot:v2(0,0.5)},
                    dead:"metal_residue_1x1",
                    dead_transform:{
                        tint:0x484848,
                    }
                },
                particles:{
                    particle:"metal_particle",
                    tint:0x484848
                },
                sounds:hit_sounds.heavy_metal
            },
            rotation_mode:RotationMode.limited,
            loot_table:id,
            height:1,
            parallax:PerspetiveSizes.medium,
        },settings.o??{})
    },
    walls:{
        door(id:string,tint:number|(number[]),settings:{
            particle?:string,
            sounds?:string,
            open_duration?:number
            o?:DeepPartial<ObstacleDef>
        }={}):ObstacleDef{
            const sounds=settings.sounds??"wood_door"
            return mergeDeep({
                id_string:id,
                collider:new RectCollider2D(v2(0,-0.15),v2(1.479996,0.15)),
                assets:{
                    particles:{
                        particle:settings.particle??"plank_particle",
                        tint:tint,
                    },
                    frame:{
                        base:"door",
                        transform:{
                            hotspot:v2(0,0.5),
                            tint:typeof tint==="number"?tint:undefined
                        },
                        tint_variations:typeof tint==="number"?undefined:tint,
                        variations:typeof tint==="number"?undefined:tint.length,
                        sprite_variations:false
                    },
                },
                rotation_mode:RotationMode.limited,
                expanded_behavior:{
                    type:0,
                    open_duration:settings.open_duration??0.15,
                    offset:0,
                    open_sound:sounds+"_open",
                    close_sound:sounds+"_close"
                },
                parallax:PerspetiveSizes.large,
            },settings.o??{})
        },
        wall(id:string,frame:string,tint:number|(number[]),health:number=200,width:number=0.2466,height:number=0.1233,particle:string="plank_particle",o:DeepPartial<ObstacleDef>={}):ObstacleDef{
            return mergeDeep({
                health:health,
                id_string:id,
                collider:new RectCollider2D(v2(-width,-height),v2(width,height)),
                assets:{
                    particles:{
                        particle:particle,
                        tint:tint,
                    },
                    frame:{
                        base:frame,
                        dead_transform:{
                            visible:false
                        },
                        transform:{
                            tint:typeof tint==="number"?tint:undefined
                        },
                        tint_variations:typeof tint==="number"?undefined:tint,
                        variations:typeof tint==="number"?undefined:tint.length,
                        sprite_variations:false
                    },
                },
                rotation_mode:RotationMode.limited,
                spawnMode:Spawn.grass,
                parallax:PerspetiveSizes.large,
            },o)
        },
        column_1(id:string,tint:number|(number[]),particle:string="plank_particle",o:DeepPartial<ObstacleDef>={}):ObstacleDef{
            return mergeDeep({
                imortal:true,
                health:1,
                id_string:id,
                collider:new RectCollider2D(v2(-0.21,-0.21),v2(0.21,0.21)),
                assets:{
                    particles:{
                        particle:particle,
                        tint:tint,
                    },
                    frame:{
                        base:"column_1",
                        transform:{
                            tint:typeof tint==="number"?tint:undefined
                        },
                        tint_variations:typeof tint==="number"?undefined:tint,
                        variations:typeof tint==="number"?undefined:tint.length,
                        sprite_variations:false
                    }
                },
                rotation_mode:RotationMode.null,
                spawnMode:Spawn.grass,
                parallax:PerspetiveSizes.large,
            },o)
        },
        group(id:string,tint:number|(number[]),settings:{
            health?:number
            particle?:string
            o?:DeepPartial<ObstacleDef>
        }={}):ObstacleDef[]{
            const health=settings.health??40
            return [
                this.column_1(id+"_column",tint,settings.particle,settings.o),

                this.wall(id+"_wall_2x1","wall_size_2x1",tint,health*(1+(2-1)*0.2),undefined,undefined,settings.particle,settings.o),
                this.wall(id+"_wall_4x1","wall_size_4x1",tint,health*(1+(4-1)*0.2),0.4933,undefined,settings.particle,settings.o),
                this.wall(id+"_wall_6x1","wall_size_6x1",tint,health*(1+(6-1)*0.2),0.739998,undefined,settings.particle,settings.o),
                this.wall(id+"_wall_8x1","wall_size_8x1",tint,health*(1+(8-1)*0.2),0.986664,undefined,settings.particle,settings.o),
                this.wall(id+"_wall_10x1","wall_size_10x1",tint,health*(1+(10-1)*0.2),1.23333,undefined,settings.particle,settings.o),
                this.wall(id+"_wall_12x1","wall_size_12x1",tint,health*(1+(12-1)*0.2),1.47999,undefined,settings.particle,settings.o),
                this.wall(id+"_wall_14x1","wall_size_14x1",tint,health*(1+(14-1)*0.2),1.72666,undefined,settings.particle,settings.o),
                this.wall(id+"_wall_16x1","wall_size_16x1",tint,health*(1+(16-1)*0.2),1.97332,undefined,settings.particle,settings.o),
                this.wall(id+"_wall_18x1","wall_size_18x1",tint,health*(1+(18-1)*0.2),2.21992,undefined,settings.particle,settings.o),
                this.wall(id+"_wall_20x1","wall_size_20x1",tint,health*(1+(20-1)*0.2),2.46666,undefined,settings.particle,settings.o),
                this.wall(id+"_wall_24x1","wall_size_24x1",tint,health*(1+(24-1)*0.2),2.95999,undefined,settings.particle,settings.o),
                this.wall(id+"_wall_28x1","wall_size_28x1",tint,health*(1+(28-1)*0.2),3.45332,undefined,settings.particle,settings.o),
            ]
        }
    },
    mushroom(id:string,loot:string,tint:number,def:DeepPartial<ObstacleDef>={}):ObstacleDef{
        return mergeDeep({
            id_string:id,
            collider:new CircleCollider2D(v2.zero,0.3),
            health:50,
            scale:{
                destroy:0.8,
                min:0.9,
                max:1.2
            },
            assets:{
                sounds:hit_sounds.organic,
                frame:{
                    dead:"mushroom_world_dead",
                    dead_transform:{tint}
                },
                particles:{
                    tint,
                    particle:"organic_particle"
                }
            },
            expanded_behavior:{
                type:5,
                loot:[{weight:1,item:loot}]
            }
        },def)
    }
}
export const WallColors=[0xffffff,0x583b08,0xffd92b,0x468edb,0xb6071e,0x42a64a,0x4e4f50]
export function Obstacles_Default_Init():ObstacleDef[]{
    return [
        {
            id_string:"barrel",
            health:110,
            collider:new CircleCollider2D(v2(0,0),0.65),
            scale:{
                destroy:0.5
            },
            assets:{
                particles:{
                    particle:"metal_particle",
                    tint:0x484848
                },
                frame:{
                    dead:"metal_residue_1x1",
                    dead_transform:{
                        tint:0x484848,
                    }
                },
                sounds:hit_sounds.heavy_metal
            },
            rotation_mode:RotationMode.full,
            onDestroyExplosion:"barrel_explosion",
            reflect_bullets:true,
            spawnMode:Spawn.grass,
            height:1,
            parallax:PerspetiveSizes.medium,
        },
        obstacles_factory.rock("rock",{tint:0x4e4f50}),
        obstacles_factory.rock("river_rock",{
            spawn_collider:new CircleCollider2D(v2.zero,1.2),
            o:{
                scale:{
                    min:1.5,
                    max:2
                },
                health:300,
                spawnMode:Spawn.river_water
            },
            tint:0x353638,
        }),
        obstacles_factory.rock("golden_rock",{tint:0xffd92b,o:{
            loot_table:"golden_rock",
            health:200,
        }}),
        obstacles_factory.rock("platinum_rock",{tint:0x468edb,o:{
            loot_table:"platinum_rock",
            health:230,
        }}),
        {
            id_string:"sillo",
            health:1,
            imortal:true,
            collider:new CircleCollider2D(v2(0,0),3.05),
            onDestroyExplosion:"barrel_explosion",
            assets:{
                particles:{
                    particle:"metal_particle",
                    tint:0x484848
                },
                sounds:hit_sounds.heavy_metal
            },
            zIndex:{
                base:zIndexes.Obstacles6
            },
            rotation_mode:RotationMode.full,
            reflect_bullets:true,
            parallax:PerspetiveSizes.xl,
            spawnMode:Spawn.grass,
        },
        {
            id_string:"oak_tree",
            health:125,
            collider:new CircleCollider2D(v2(0,0),0.45),
            spawnCollider:new CircleCollider2D(v2(0,0),1.5),
            scale:{
                min:1,
                max:1.2,
                destroy:0.75,
            },
            world_shadow:{
                collider:new CircleCollider2D(v2(0,0),2),
            },
            assets:{
                particles:{},
                frame:{
                    biome_skins:["snow","fall_1","fall_2"],
                },
                sounds:hit_sounds.tree
            },
            zIndex:{
                base:zIndexes.Obstacles5
            },
            rotation_mode:RotationMode.full,
            below:{
                collider:new CircleCollider2D(v2(0,0),2),
                alpha:30
            },
            parallax:PerspetiveSizes.large,
            spawnMode:Spawn.grass,
        },
        {
            id_string:"pine_tree",
            health:180,
            collider:new CircleCollider2D(v2(0,0),0.5),
            spawnCollider:new CircleCollider2D(v2(0,0),2),
            scale:{
                min:1,
                max:1.2,
                destroy:0.75,
            },
            world_shadow:{
                collider:new CircleCollider2D(v2(0,0),2.8),
            },
            assets:{
                particles:{
                    particle:"oak_tree_particle"
                },
                frame:{
                    dead:"oak_tree_dead",
                    biome_skins:["snow","fall_1","fall_2"],
                },
                sounds:hit_sounds.tree
            },
            zIndex:{
                base:zIndexes.Obstacles6
            },
            rotation_mode:RotationMode.full,
            below:{
                collider:new CircleCollider2D(v2(0,0),2.8),
                alpha:30
            },
            parallax:PerspetiveSizes.giant,
            spawnMode:Spawn.grass,
        },
        obstacles_factory.bush("bush",{
            o:{
                assets:{
                    frame:{
                        biome_skins:["snow","fall_1","fall_2"],
                    },
                }
            }
        }),
        obstacles_factory.bush("squared_bush",{
            collider:new RectCollider2D(v2.new(-1.1,-1.1),v2.new(1.1,1.1)),
            o:{
                health:130,
                scale:{
                    min:1,
                    max:1.1,
                },
                assets:{
                    frame:{
                        biome_skins:["snow","fall_1","fall_2"],
                        dead:"bush_dead",
                    },
                }
            }
        }),
        obstacles_factory.box("box",{
            o:{
                loot_table:"normal_loot",
                assets:{
                    frame:{
                        variations:2
                    }
                }
            }
        }),
        obstacles_factory.crate("wood_crate",{
            o:{
                assets:{
                    particles:{
                        particle:"plank_particle",
                        tint:0x583b08
                    },
                    sounds:hit_sounds.wood,
                    frame:{
                        biome_skins:["snow"],
                    }
                },
                interactDestroy:true,
            }
        }),
        obstacles_factory.crate("campfire_crate",{
            o:{
                assets:{
                    particles:{
                        particle:"plank_particle",
                        tint:0x0a753d
                    },
                    frame:{
                        dead_transform:{
                            tint:0x0a753d,
                        },
                        biome_skins:["snow"],
                    },
                    sounds:hit_sounds.wood
                },
                invisible_on_map:true,
                interactDestroy:true,
            }
        }),
        obstacles_factory.crate("md_crate",{
            o:{
                assets:{
                    particles:{
                        particle:"plank_particle",
                        tint:0x7021d3
                    },
                    frame:{
                        dead_transform:{
                            tint:0x7021d3,
                        },
                        biome_skins:["snow"],
                    },
                    sounds:hit_sounds.wood
                },
                invisible_on_map:true,
                interactDestroy:true,
            }
        }),
        obstacles_factory.crate("knife_crate",{
            o:{
                assets:{
                    particles:{
                        particle:"plank_particle",
                        tint:0x414860
                    },
                    frame:{
                        dead_transform:{
                            tint:0x414860,
                        },
                        biome_skins:["snow"],
                    },
                    sounds:hit_sounds.wood
                },
                invisible_on_map:true,
                interactDestroy:true,
            }
        }),
        obstacles_factory.crate("copper_crate",{
            o:{
                health:140,
                assets:{
                    frame:{
                        dead:"metal_residue_1x1",
                        dead_transform:{
                            tint:0xcc742d,
                            scale:2.3
                        },
                        biome_skins:["snow"],
                    },
                    particles:{
                        particle:"metal_particle",
                        tint:0xcc742d,
                    },
                    sounds:hit_sounds.light_metal
                },
                invisible_on_map:true,
                reflect_bullets:true,
            }
        }),
        obstacles_factory.crate("iron_crate",{
            o:{
                health:180,
                assets:{
                    frame:{
                        dead:"metal_residue_1x1",
                        dead_transform:{
                            tint:0x656877,
                            scale:2.3
                        },
                        biome_skins:["snow"],
                    },
                    particles:{
                        particle:"metal_particle",
                        tint:0x656877,
                    },
                    sounds:hit_sounds.light_metal
                },
                invisible_on_map:true,
                reflect_bullets:true,
                collider:new RectCollider2D(v2(-0.8,-0.8),v2(0.8,0.8)),
            }
        }),
        obstacles_factory.crate("gold_crate",{
            o:{
                health:180,
                assets:{
                    frame:{
                        dead:"metal_residue_1x1",
                        dead_transform:{
                            tint:0xffd92b,
                            scale:2.3
                        },
                        biome_skins:["snow"],
                    },
                    particles:{
                        particle:"metal_particle",
                        tint:0xffd92b,
                    },
                    sounds:hit_sounds.light_metal
                },
                invisible_on_map:true,
                reflect_bullets:true,
                collider:new RectCollider2D(v2(-0.8,-0.8),v2(0.8,0.8)),
            }
        }),
        obstacles_factory.crate("ammo_crate",{
            o:{
                health:200,
                resistence:1,
                assets:{
                    particles:{
                        particle:"metal_particle",
                        tint:0x0a753d
                    },
                    sounds:hit_sounds.metal,
                    frame:{
                        dead:"metal_residue_1x1",
                        dead_transform:{
                            tint:0x0a753d
                        }
                    }
                },
                decal:{
                    def:"wood_pallet",
                    scale:1.6
                },
                loot_table:"ammo_crate",
            }
        }),
        obstacles_factory.button("red_button"),
        obstacles_factory.button("blue_button"),
        obstacles_factory.button("green_button"),
        obstacles_factory.button("yellow_button"),
        {
            id_string:"airdrop_locked",
            imortal:true,
            collider:new RectCollider2D(v2(-0.88,-0.88),v2(0.88,0.88)),
            assets:{
                particles:{
                    particle:"metal_particle",
                    tint:0x656877,
                },
                sounds:hit_sounds.heavy_metal,
            },
            rotation_mode:RotationMode.null,
            height:1,
            reflect_bullets:true,
            expanded_behavior:{
                type:3,
                delay:2.8,
                sound:"airdrop_unlocking_1",
                obstacles:[
                    {id:"iron_crate",weight:10},
                    {id:"gold_crate",weight:1},
                ],
                sprites:{
                    0:{image:"airdrop_locked_1"},
                    1:{image:"airdrop_locked_2"},
                },
                first_particles:[
                    {
                        frame:{
                            image:"airdrop_particle_1",
                            scale:2,
                            zIndex:zIndexes.Particles
                        },
                        count:1,
                        delay:0
                    }
                ],
                transform_particles:[
                    {
                        frame:{
                            image:"airdrop_particle_2",
                            scale:2,
                            zIndex:zIndexes.Particles
                        },
                        count:10,
                        delay:0
                    }
                ]
            },
            health:1,
            parallax:PerspetiveSizes.large,
        },
        obstacles_factory.chest("military_chest",{
            o:{
                assets:{
                    frame:{
                        dead:"wood_residue_1x2",
                        dead_transform:{
                            tint:0x628254,
                            scale:1.5
                        },
                    },
                    particles:{
                        particle:"plank_particle",
                        tint:0x628254
                    },
                    sounds:hit_sounds.wood
                },
                invisible_on_map:true,
            }
        }),
        obstacles_factory.chest("md_chest",{
            o:{
                assets:{
                    particles:{
                        particle:"plank_particle",
                        tint:0x161616
                    },
                    frame:{
                        dead:"wood_residue_1x21",
                    },
                    sounds:hit_sounds.wood
                },
                invisible_on_map:true,
            }
        }),
        
        obstacles_factory.walls.door("wood_door",WallColors,{
            o:{
                health:60,
                assets:{
                    sounds:hit_sounds.wood
                }
            }
        }),
        obstacles_factory.walls.door("metal_door",WallColors,{
            sounds:"metal_door",
            particle:"metal_particle",
            o:{
                imortal:true,
                reflect_bullets:true,
                assets:{
                    sounds:hit_sounds.heavy_metal
                }
            }
        }),
        ...obstacles_factory.walls.group("wood",WallColors,{
            o:{
                assets:{
                    sounds:hit_sounds.wood
                }
            }
        }),
        ...obstacles_factory.walls.group("stone",WallColors,{
            o:{
                assets:{
                    sounds:hit_sounds.rock,
                    particles:{
                        variations:2,
                    }
                },
            },
            particle:"rock_particle",
            health:80,
        }),
        {
            id_string:"window",
            health:20,

            passable_by_bullets:true,
            keep_collision_on_die:true,
            collider:new RectCollider2D(v2(-0.16,-0.74),v2(0.16,0.74)),
            assets:{
                frame:{
                    transform:{
                        alpha:200
                    },
                    dead:"glass_residue_1x4",
                    dead_transform:{
                        tint:0x7ca0bc,
                        scale2:v2(0.5,0.7)
                    }
                },
                particles:{
                    particle:"glass_particle",
                    variations:3,
                    tint:0x7ca0bc
                },
                sounds:hit_sounds.glass,
            },
            zIndex:{
                base:zIndexes.Obstacles1
            },
            rotation_mode:RotationMode.limited,
            parallax:PerspetiveSizes.medium,
        },
        {
            id_string:"iron_ladder_bottom",
            collider:new RectCollider2D(v2(-0.15,-0.5),v2(0.15,0.5)),
            imortal:true,
            assets:{
                frame:{
                    base:"iron_ladder",
                },
                sounds:hit_sounds.heavy_metal,
                particles:{
                    particle:"metal_particle",
                    tint:0x656877,
                },
            },
            reflect_bullets:true,
            rotation_mode:RotationMode.limited,
            expanded_behavior:{
                type:2,
                action_time:1,
                interact_side:[{
                    pos:v2(-0.7,0),
                    rot:0,
                    dest_pos:v2(0.7,0)
                }],
                floor_walk:1,
            },
            parallax:PerspetiveSizes.medium,
        },
        {
            id_string:"iron_ladder_top",
            imortal:true,
            collider:new RectCollider2D(v2(-0.15,-0.5),v2(0.15,0.5)),
            assets:{
                frame:{
                    base:"iron_ladder",
                },
                sounds:hit_sounds.heavy_metal,
                particles:{
                    particle:"metal_particle",
                    tint:0x656877,
                },
            },

            reflect_bullets:true,
            rotation_mode:RotationMode.limited,

            expanded_behavior:{
                type:2,
                action_time:1,
                interact_side:[{
                    pos:v2(0.8,0),
                    rot:180,
                    dest_pos:v2(-0.7,0)
                }],
                floor_walk:-1,
            },
            parallax:PerspetiveSizes.medium,
        },
        /*
        obstacles_factory.crate("platinum_crate",0x468edb,{
            health:500,
            material:"iron",
            reflect_bullets:true,
            scale:{
                destroy:0.75,
            },
            collider:RectCollider2D.centered(v2.zero(),v2(3,3)),
            height:0,
            invisible_on_map:true,
        }),
        */

        //Furnitunes
        {
            id_string:"normal_tv",
            health:150,
            collider:new RectCollider2D(v2(-0.4,-0.4),v2(0.4,0.4)),
            reflect_bullets:true,
            no_collision:true,
            assets:{
                frame:{
                    dead:"metal_residue_1x1",
                    dead_transform:{
                        tint:0x484848,
                        scale:0.85
                    }
                },
                particles:{
                    particle:"metal_particle",
                    tint:0x484848,
                },
                sounds:hit_sounds.light_metal,
            },
            rotation_mode:RotationMode.limited,
            zIndex:{
                base:zIndexes.Obstacles4
            },
            parallax:PerspetiveSizes.medium,
        },
        {
            id_string:"computer",
            health:200,
            collider:new RectCollider2D(v2(-0.4,-0.39),v2(0.4,0.39)),
            reflect_bullets:true,
            no_collision:true,
            assets:{
                frame:{
                    dead:"metal_residue_1x1",
                    dead_transform:{
                        tint:0xc1c3cb,
                        scale:2,
                        hotspot:v2.half_one
                    },
                    transform:{
                        hotspot:v2(0.3,0.39)
                    }
                },
                particles:{
                    particle:"metal_particle",
                    tint:0xc1c3cb,
                },
                sounds:hit_sounds.light_metal,
            },
            rotation_mode:RotationMode.limited,
            zIndex:{
                base:zIndexes.Obstacles4
            },
            parallax:PerspetiveSizes.medium,
        },
        {
            id_string:"couch_3x1",
            health:150,
            collider:new RectCollider2D(v2(-0.55,-1.4),v2(0.55,1.4)),
            scale:{
                destroy:0.8
            },
            assets:{
                sounds:hit_sounds.tissue,
                particles:{
                    particle:"tissue_particle",
                    tint:0xdfe1e4
                },
            },
            rotation_mode:RotationMode.limited,
            height:1,
            parallax:PerspetiveSizes.medium,
        },
        {
            id_string:"large_drawer",
            health:110,
            collider:new RectCollider2D(v2(-0.475,-1.15),v2(0.475,1.15)),
            scale:{
                destroy:0.8
            },
            assets:{
                frame:{
                    transform:{
                        hotspot:v2(0.445,0.5)
                    },
                    dead:"wood_residue_1x2",
                    dead_transform:{
                        tint:0x5f3d07,
                    }
                },
                particles:{
                    particle:"plank_particle",
                    tint:0x583b08
                },
                sounds:hit_sounds.wood
            },
            rotation_mode:RotationMode.limited,
            loot_table:"drawer_loot",
            height:1,
            parallax:PerspetiveSizes.medium,
        },
        {
            id_string:"small_stove",
            health:100,
            collider:new RectCollider2D(v2(-0.6,-0.6),v2(0.6,0.6)),
            scale:{
                destroy:0.8
            },
            assets:{
                frame:{
                    variations:2,
                    transform:{
                        hotspot:v2(0.4495,0.5)
                    },
                    dead:"metal_residue_1x1",
                    dead_transform:{
                        tint:0x484848,
                    }
                },
                particles:{
                    particle:"metal_particle",
                    tint:0x484848
                },
                sounds:{
                    ...hit_sounds.heavy_metal,
                    break:"heavy_metal_break_2"
                },
            },
            rotation_mode:RotationMode.limited,
            onDestroyExplosion:"barrel_explosion",
            reflect_bullets:true,
            height:1,
            parallax:PerspetiveSizes.medium,
        },
        {
            id_string:"sink",
            health:100,
            collider:new RectCollider2D(v2(-0.6,-0.6),v2(0.6,0.6)),
            scale:{
                destroy:0.8
            },
            assets:{
                frame:{
                    variations:2,
                    dead:"metal_residue_1x1",
                    dead_transform:{
                        tint:0x484848,
                    }
                },
                particles:{
                    particle:"metal_particle",
                    tint:0x484848
                },
                sounds:hit_sounds.heavy_metal,
            },
            rotation_mode:RotationMode.limited,
            reflect_bullets:true,
            height:1,
            parallax:PerspetiveSizes.medium,
        },
        {
            id_string:"large_kitchen_drawer",
            health:100,
            collider:new RectCollider2D(v2(-0.55,-1.15),v2(0.55,1.15)),
            scale:{
                destroy:0.8
            },
            assets:{
                frame:{
                    variations:2,
                    transform:{
                        hotspot:v2(0.45,0.5)
                    },
                    dead:"wood_residue_1x2",
                    dead_transform:{
                        tint:0x5f3d07,
                    },
                },
                particles:{
                    particle:"plank_particle",
                    tint:0x583b08
                },
                sounds:hit_sounds.wood,
            },
            rotation_mode:RotationMode.limited,
            loot_table:"wood_crate",
            height:1,
            parallax:PerspetiveSizes.medium,
        },

        {
            id_string:"wood_table",
            health:100,
            no_collision:true,
            passable_by_bullets:true,
            collider:new RectCollider2D(v2(-0.85,-1.2),v2(0.85,1.2)),
            scale:{
                destroy:0.9
            },
            assets:{
                frame:{
                    dead:"wood_residue_1x2",
                    dead_transform:{
                        tint:0x5f3d07,
                    }
                },
                particles:{
                    particle:"plank_particle",
                    tint:0x583b08
                },
                sounds:hit_sounds.wood,
            },
            zIndex:{
                base:zIndexes.Obstacles3
            },
            rotation_mode:RotationMode.limited,
            parallax:PerspetiveSizes.medium,
        },
        {
            id_string:"wood_table_bonesaw",
            health:100,
            no_collision:true,
            passable_by_bullets:true,
            collider:new RectCollider2D(v2(-0.85,-1.2),v2(0.85,1.2)),
            loot_table:[{weight:1,item:"bonesaw"}],
            scale:{
                destroy:0.9
            },
            assets:{
                frame:{
                    base:"wood_table",
                    dead:"wood_residue_1x2",
                    dead_transform:{
                        tint:0x5f3d07,
                    }
                },
                aditional_sprites:[{
                    image:"bonesaw",
                    hotspot:v2.half_one,
                    position:v2(-0.2,0.5),
                    rotation:2,
                    scale:2
                }],
                particles:{
                    particle:"plank_particle",
                    tint:0x583b08
                },
                sounds:hit_sounds.wood,
            },
            zIndex:{
                base:zIndexes.Obstacles3
            },
            rotation_mode:RotationMode.limited,
            parallax:PerspetiveSizes.medium,
        },
        {
            id_string:"wood_chair",
            health:80,
            collider:new RectCollider2D(v2(-0.49,-0.47),v2(0.49,0.47)),
            scale:{
                destroy:0.9
            },
            assets:{
                frame:{
                    dead:"wood_residue_1x1",
                    dead_transform:{
                        tint:0x5f3d07,
                    },
                },
                particles:{
                    particle:"plank_particle",
                    tint:0x583b08
                },
                sounds:hit_sounds.wood,
            },
            rotation_mode:RotationMode.limited,
            height:1,
            parallax:PerspetiveSizes.small,
        },
        {
            id_string:"small_bed",
            health:140,
            collider:new RectCollider2D(v2(-0.8,-1.28),v2(0.8,1.28)),
            scale:{
                destroy:0.8
            },
            assets:{
                frame:{
                    variations:2,
                    dead:"wood_residue_1x2",
                    dead_transform:{
                        tint:0x5f3d07,
                        scale:2.3
                    },
                },
                particles:{
                    particle:"tissue_particle",
                    tint:[0xdfe1e4,0x3f4658]
                },
                sounds:hit_sounds.tissue
            },
            rotation_mode:RotationMode.limited,
            loot_table:"wood_crate",
            height:1,
            parallax:PerspetiveSizes.medium,
        },

        obstacles_factory.gun_mount(undefined,{
            id:"empty_wood_gun_mount",
        }),

        obstacles_factory.mushroom("brown_mushroom_world","brown_mushroom",0x9d602a),
        obstacles_factory.mushroom("yellow_mushroom_world","yellow_mushroom",0xdab708),
        obstacles_factory.mushroom("blue_mushroom_world","blue_mushroom",0x186be6),
    ]
}