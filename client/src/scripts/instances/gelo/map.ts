import { Container2D, Graphics2D, Grid2D, Sprite2D, Surface, WebglRenderer } from "common/engine/web.ts";
import { ColorM, gel_events, hash, matrix4, Stream, v2, v2m, Vec2 } from "common/engine/core.ts";
import { Layers, MinimapObject, MinimapObjectType, zIndexes } from "common/scripts/others/constants.ts";
import { Floor, Floors, FloorType, type MapBiomeDef, TerrainManager } from "common/scripts/others/terrain.ts";
import { GameGELO } from "../gel.ts";
import { GetObstacleBaseFrame } from "../objects/static_body/obstacle.ts";
import { type MinimapLayer } from "../../ui/additional_info.ts";
import { ComponentDef } from "common/scripts/definitions/main/instances.ts";

export const MINIMAP_METER_SIZE=10
export const MINIMAP_TILE_SIZE=2048

export interface CC_GameMapConfig{
    seed?:number
    size?:Vec2
    default_layer?:number
    default_floor?:FloorType
    biome?:MapBiomeDef
    terrain?:Floor[]
}
export type CC_GameMap=GameGELO&{
    terrain:TerrainManager
    seed:number
    size:Vec2
    biome:MapBiomeDef    
    minimap:{
        enabled:boolean
        surface?:Surface
        objects:MinimapObject[]
        images:Record<number,HTMLImageElement>
        generation:number
        tiles:Vec2
        meter_size:number
        tile_size:number
        conv:{
            meter2pixel:number
            pixel2meter:number
            map2pixel:number
            pixel2map:number
            meter2map:number
            map2meter:number
        }
        layer:MinimapLayer
    }

    default_layer:number
    default_floor:FloorType

    grid_gfx:Grid2D
    terrain_gfx:Record<number,Graphics2D>

    set_map(config:CC_GameMapConfig):void
    draw_terrain():void

    floor_color(type:FloorType,tint?:number):string
    draw_minimap(objects?:MinimapObject[]):Promise<void>
}

export const cc_gamemap:ComponentDef<CC_GameMap>={
    id_string:"cc_gamemap",

    events:{
        [gel_events.bind]:function(){
            this.name_id="gamemap"
            this.terrain=new TerrainManager()

            this.grid_gfx=new Grid2D()
            this.grid_gfx.line_width=0.05
            this.grid_gfx.size=5
            this.grid_gfx.stroke=ColorM.rgba(0,0,0,25)
            this.grid_gfx.zIndex=zIndexes.Grid
            this.grid_gfx.layer=Layers.Normal
            this.minimap={
                enabled:false,
                objects:[],
                images:{},
                generation:0,
                tiles:v2.zero(),
                meter_size:MINIMAP_METER_SIZE,
                tile_size:MINIMAP_TILE_SIZE,
                conv:{
                    meter2pixel:1,
                    pixel2meter:1,
                    map2pixel:1,
                    pixel2map:1,
                    meter2map:1,
                    map2meter:1
                },
                layer:{
                    zIndex:0,
                    draw:(ctx,ui)=>{
                        const minimap=this.minimap
                        const tile=minimap.conv.map2meter
                        ctx.fillStyle=ColorM.number2hex(this.biome.floors[FloorType.Void]??Floors[FloorType.Void].default_color)
                        ctx.fillRect(ui.view.min.x,ui.view.min.y,ui.view.max.x-ui.view.min.x,ui.view.max.y-ui.view.min.y)
                        const x0=Math.max(0,Math.floor(ui.view.min.x/tile))
                        const y0=Math.max(0,Math.floor(ui.view.min.y/tile))
                        const x1=Math.min(minimap.tiles.x-1,Math.floor(ui.view.max.x/tile))
                        const y1=Math.min(minimap.tiles.y-1,Math.floor(ui.view.max.y/tile))
                        for(let y=y0;y<=y1;y++){
                            for(let x=x0;x<=x1;x++){
                                const image=minimap.images[hash.hash_2d(x,y)]
                                if(!image)continue
                                ctx.drawImage(image,x*tile,y*tile,image.naturalWidth*minimap.conv.pixel2meter,image.naturalHeight*minimap.conv.pixel2meter)
                            }
                        }
                    }
                }
            }

            this.seed=0
            this.size=v2.zero()
            this.default_layer=Layers.Normal
            this.default_floor=FloorType.Void
            this.biome={floors:{},musics:[],textures:[]}
        },

        [gel_events.registry]:function(){
            this.scene.map=this
            this.scene.camera.add_object(this.grid_gfx)
            this.scene.ui?.additional_info?.add_layer(this.minimap.layer)
        },

        [gel_events.unregistry]:function(){
            this.grid_gfx.destroy()
            this.scene.ui?.additional_info?.remove_layer(this.minimap.layer)

            for(const key in this.terrain_gfx){
                this.terrain_gfx[key].destroy()
            }
            this.minimap.generation++
            this.minimap.surface?.free?.()
            this.minimap.surface=undefined
            this.minimap.images={}

            this.terrain_gfx={}
        },

        [gel_events.tick]:function(_dt:number){
            const camera_position=this.scene.camera.position
            const camera_size=this.scene.camera.size

            const grid=this.grid_gfx
            const begin=v2(camera_size.x/2,camera_size.y/2)

            v2m.sub(begin,camera_position,begin)
            v2m.min2(begin,v2(grid.size,grid.size))
            v2m.dscale(begin,begin,grid.size)
            v2m.floor(begin)
            v2m.sub_component(begin,1,1)

            const end=v2(camera_size.x/grid.size+2,camera_size.y/grid.size+2)

            v2m.ceil(end)
            v2m.add(end,end,begin)
            v2m.max2(end,v2.dscale(this.size,grid.size))

            grid.begin=begin
            grid.end=end
        },

        [gel_events.net_decode](stream:Stream){
            const [minimap_enabled]=stream.read_boolean_group()
            this.seed=stream.read_uint32()
            this.size=stream.read_pos2()
            this.default_floor=stream.read_uint8()
            this.default_layer=stream.read_int8()
            this.grid_gfx.layer=this.default_layer
            this.biome=stream.read_any(2,2)
            this.terrain.clear()
            stream.read_array(()=>{
                const type=stream.read_uint8()
                const layer=stream.read_int8()
                const [smooth,visible,has_tint]=stream.read_boolean_group()
                const tint=has_tint?stream.read_uint32():undefined
                const hb=stream.read_collider()
                this.terrain.add_floor({type,layer,smooth,visible,tint,hb})
            },3)
            this.draw_terrain()
            this.minimap.enabled=minimap_enabled
            if(minimap_enabled){
                const objects:MinimapObject[]=stream.read_array(()=>{
                    const type=stream.read_uint8()
                    switch(type){
                        case MinimapObjectType.Obstacle:{
                            return {
                                type,
                                def:stream.read_uint16(),
                                layer:stream.read_uint8(),
                                position:stream.read_pos2(),
                                rotation:stream.read_float32(),
                                scale:stream.read_float32(),
                                variation:stream.read_uint8(),
                                skin:stream.read_uint8()
                            }
                        }
                        case MinimapObjectType.Building:{
                            return {type}
                        }
                        case MinimapObjectType.Region:{
                            return {
                                type,
                                position:stream.read_pos2(),
                                name:stream.read_string_sized(1)
                            }
                        }
                    }
                    return {type:0}
                },2) as MinimapObject[]
                this.draw_minimap(objects).catch((e)=>console.error(e))
            }
        },
    },

    methods:{
        set_map(config:CC_GameMapConfig):void{
            this.seed=config.seed??0
            this.size=config.size??v2.zero()
            this.default_layer=Layers.Normal
            this.default_floor=FloorType.Void
            this.grid_gfx.layer=this.default_layer
            this.biome={floors:{},musics:[],textures:[]}

            this.terrain.clear()
            for(const f of config.terrain??[]){
                this.terrain.add_floor(f)
            }
            this.draw_terrain()
        },
        draw_terrain(){
            const flb=this.biome.floors[FloorType.Void]

            this.scene.camera.renderer.set_background_color(
                ColorM.number(
                    flb!==undefined
                        ?flb
                        :Floors[FloorType.Void].default_color
                )
            )

            for(const key in this.terrain_gfx){
                this.terrain_gfx[key].destroy()
            }

            this.terrain_gfx={}

            for(const f of this.terrain.floors){
                if(!f.visible)continue

                if(!this.terrain_gfx[f.layer]){
                    const gfx=new Graphics2D()

                    gfx.initialize(this.scene.camera.ctx)
                    this.scene.camera.add_object(gfx)

                    gfx.layer=f.layer
                    this.terrain_gfx[f.layer]=gfx
                }

                const flb=this.biome.floors[f.type as FloorType]
                const ctx=this.terrain_gfx[f.layer].ctx

                ctx.begin_path()
                ctx.collider(f.hb)

                ctx.fill_color=ColorM.number(
                    f.tint??(
                        flb!==undefined
                            ?flb
                            :Floors[f.type as FloorType].default_color
                    )
                )

                ctx.fill()
            }
        },
        async draw_minimap(objects?:MinimapObject[]){
            if(objects)this.minimap.objects=objects
            const minimap=this.minimap
            const generation=++minimap.generation
            const surface=minimap.surface??=new Surface(this.scene.camera.renderer as WebglRenderer)
            const tile_size=Math.min(MINIMAP_TILE_SIZE,surface.max_size)
            minimap.meter_size=MINIMAP_METER_SIZE
            minimap.tile_size=tile_size
            minimap.conv={
                    meter2pixel:minimap.meter_size,
                    pixel2meter:1/minimap.meter_size,
                    map2pixel:tile_size,
                    pixel2map:1/tile_size,
                    meter2map:minimap.meter_size/tile_size,
                    map2meter:tile_size/minimap.meter_size,
            }
            minimap.images={}
            minimap.tiles=v2(Math.ceil(this.size.x*minimap.conv.meter2map),Math.ceil(this.size.y*minimap.conv.meter2map))

            surface.clear_color=ColorM.number(this.biome.floors[FloorType.Void]??Floors[FloorType.Void].default_color)
            surface.set_size(v2(tile_size,tile_size),v2(minimap.conv.map2meter,minimap.conv.map2meter))

            const ctx=surface.ctx
            ctx.clear()
            const terrain=this.terrain_gfx[this.default_layer]
            if(terrain)ctx.draw_batcher(terrain.ctx.batcher)

            ctx.save()
            ctx.stroke_color=ColorM.rgba(0,0,0,25)
            ctx.line_width=Math.max(0.05,minimap.conv.pixel2meter)
            ctx.begin_path()
            ctx.grid(0,0,Math.floor(this.size.x/5),Math.floor(this.size.y/5),5)
            ctx.stroke()
            ctx.restore()

            const defs=this.app.definitions.obstacles
            const root=new Container2D()
            for(const o of minimap.objects){
                if(o.type!==MinimapObjectType.Obstacle||o.layer!==this.default_layer)continue
                const def=defs.getFromNumberSafe(o.def)
                if(!def)continue
                const frame=this.app.resources.get_frame(GetObstacleBaseFrame(def,o.variation,o.skin))
                if(!frame)continue

                const container=new Container2D()
                container.position=o.position
                container.rotation=o.rotation
                container.scale=v2(o.scale,o.scale)
                container.zIndex=def.zIndex?.base??zIndexes.Obstacles1

                const sprite=new Sprite2D()
                sprite.frame=frame
                sprite.transform_frame({scale:2,hotspot:v2.half_one})
                if(def.assets?.frame?.transform)sprite.transform_frame(def.assets.frame.transform)
                const tints=def.assets?.frame?.tint_variations
                if(tints){
                    const a=sprite.tint.a
                    sprite.tint=ColorM.number(tints[Math.max(0,Math.min(o.variation-1,tints.length-1))])
                    sprite.tint.a=a
                }
                container.add_child(sprite)
                root.add_child(container)
            }
            surface.draw_object(root)
            root.destroy()

            try{
                for(let y=0;y<minimap.tiles.y;y++){
                    for(let x=0;x<minimap.tiles.x;x++){
                        if(minimap.generation!==generation)return
                        const min=v2.scale(v2(x,y),minimap.conv.map2meter)
                        const size=v2(
                            Math.min(tile_size,Math.ceil((this.size.x-min.x)*minimap.conv.meter2pixel)),
                            Math.min(tile_size,Math.ceil((this.size.y-min.y)*minimap.conv.meter2pixel))
                        )
                        let image:HTMLImageElement|undefined
                        for(let attempt=0;attempt<3&&!image;attempt++){
                            surface.render(true,matrix4.mul(surface.matrix,matrix4.translation_2d(v2.neg(min))))
                            try{
                                image=await surface.to_image(size)
                            }catch(e){
                                if(attempt===2)console.warn(`Minimap tile ${x},${y} failed:`,e)
                            }
                            if(minimap.generation!==generation)return
                        }
                        if(image)minimap.images[hash.hash_2d(x,y)]=image
                    }
                }
            }finally{
                if(minimap.generation===generation)ctx.clear()
            }
        },
    },
}