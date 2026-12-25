import { ColorM, DynamicStream, random, StaticStream, Stream, v2, Vec2 } from "common/engine/core.ts";
import { build_setting_input, ClientScene2D, HideElement, InputEventType, Key, SettingDef, ShowElement, SMDE_Menu, Sound } from "common/engine/web.ts";
import { type BuildingDef } from "common/scripts/definitions/objects/buildings_base.ts";
import { Layers } from "common/scripts/others/constants.ts";
import { type Application } from "../../main/app.ts";
import { PlayScene } from "../play/scene.ts";
import { building_to_string, editor_events, editor_objects, type EditorObject, type EditorObjectDef } from "./objects.ts";
import { download_file, is_binary } from "../../main/desktop.ts";
import { sources } from "../../main/config.ts";

export class EditorWindow{
    editor:EditorScene
    elem:SMDEWindow
    default_rect:{left:number,top:number,width:number,height:number,visible:boolean}
    constructor(editor:EditorScene,id:string,rect:{left:number,top:number,width:number,height:number,visible:boolean}){
        this.editor=editor
        this.default_rect=rect
        this.elem=document.createElement("smde-window") as SMDEWindow
        this.elem.id=id
        this.elem.className="editor-window"
        this.elem.addEventListener("close",(e)=>{
            e.preventDefault()
            this.elem.style.display="none"
        })
        editor.ui_root.appendChild(this.elem)
        this.reset()
    }
    open(){
        this.elem.style.display=""
        this.editor.to_mouse_position(this.elem)
    }
    reset(){
        const r=this.default_rect
        this.elem.style.left=r.left+"px"
        this.elem.style.top=r.top+"px"
        this.elem.set_size(r.width,r.height)
        this.elem.style.display=r.visible?"":"none"
    }
}

export class ObjectsEditorWindow extends EditorWindow{
    tree:SMDETree
    constructor(editor:EditorScene){
        super(editor,"game-editor-objects-window",{left:10,top:10,width:260,height:420,visible:true})
        const create=document.createElement("button")
        create.className="btn-green"
        create.textContent="Create"
        create.onclick=()=>{
            const menu=this.editor.open_menu()
            for(const id in this.editor.editor_defs){
                const def=this.editor.editor_defs[id]
                if(def.hidden)continue
                menu.add_option(def.name,()=>{
                    this.editor.select(this.editor.spawn_object(id,{position:v2.maxDecimal(this.editor.camera.position,2)}))
                })
            }
        }
        this.tree=document.createElement("smde-tree") as SMDETree
        const objects=document.createElement("div")
        objects.style.position="relative"
        objects.appendChild(this.tree)
        this.elem.content.appendChild(create)
        this.elem.content.appendChild(document.createElement("hr"))
        this.elem.content.appendChild(objects)
    }
    add(obj:EditorObject,tree:SMDETree=this.tree):HTMLElement{
        if(obj.editor_children){
            obj.editor_subtree=document.createElement("smde-tree") as SMDETree
            return tree.add_subtree(obj.editor_def.name,obj.editor_subtree,()=>this.editor.object_menu(obj))
        }
        const span=document.createElement("span")
        span.innerText=obj.editor_def.name
        return tree.add_option(obj.editor_def.name,span,()=>this.editor.object_menu(obj))
    }
    clear(){
        this.tree.clear()
    }
}

export class EditorScene extends PlayScene{
    editor_defs:Record<string,EditorObjectDef>={}
    editor_list:EditorObject[]=[]
    selected?:EditorObject

    ui_root!:HTMLDivElement
    game_ui:HTMLElement=document.querySelector("#game-ui") as HTMLElement
    windows:Record<string,EditorWindow>={}
    objects_window!:ObjectsEditorWindow
    context_menu!:SMDE_Menu
    menu?:SMDE_Menu

    settings:Record<string,any>={}
    settings_default:Record<string,any>={
        name:"building",
        textures:"/assets/kspr/common",
        "b.id_string":"building",
        snap:0.1,
    }

    dragging?:Vec2
    drag_applied:Vec2=v2.zero()
    drag_moved:boolean=false
    mouse_screen:Vec2=v2.zero()

    constructor(app:Application){
        super()
        for(const def of editor_objects)this.add_editor_def(def)
        this.init(app)
        this.clear()
    }

    override on_init(){
        ClientScene2D.prototype.on_init.call(this)
        this.camera.visible_callback=(o)=>(o.propertys?.["all_layers"]||o.layer<=this.camera.layer)
        this.camera.aspect_lock=true
        this.camera.layer=Layers.Normal

        const track=(e:PointerEvent)=>{
            this.mouse_screen=v2(e.clientX,e.clientY)
        }
        document.addEventListener("pointerdown",track,true)
        document.addEventListener("pointermove",track,true)

        this.ui_root=document.createElement("div")
        this.ui_root.className="game-editor-ui"
        HideElement(this.ui_root)
        document.body.appendChild(this.ui_root)

        this.windows["settings"]=new EditorWindow(this,"game-editor-settings-window",{left:10,top:440,width:260,height:420,visible:false})
        this.objects_window=new ObjectsEditorWindow(this)
        this.windows["objects"]=this.objects_window
        this.windows["properties"]=new EditorWindow(this,"game-editor-properties-window",{left:innerWidth-330,top:10,width:320,height:600,visible:true})
        this.windows["properties"].elem.content.style.display="flex"
        this.windows["properties"].elem.content.style.flexDirection="column"
        this.windows["properties"].elem.content.style.overflowY="auto"
        this.windows["settings"].elem.content.style.overflowY="auto"

        this.context_menu=this.make_context_menu()
        this.context_menu.style.display="none"
        this.context_menu.addEventListener("close",(e)=>{
            e.preventDefault()
            this.context_menu.style.display="none"
        })
        this.ui_root.appendChild(this.context_menu)

        this.app.input.listener.on(InputEventType.KeyDown,(e:{key:Key,element?:HTMLElement})=>this.on_key_down(e.key,e.element))
        this.app.input.listener.on(InputEventType.KeyUp,(e:{key:Key})=>{
            if(e.key!==Key.Mouse_Left||!this.dragging)return
            this.dragging=undefined
            if(this.drag_moved)this.update_properties_window()
        })
    }

    add_editor_def(def:EditorObjectDef){
        this.editor_defs[def.id_string]=def
    }

    override clear(){
        super.clear()
        this.editor_list.length=0
        this.selected=undefined
        this.dragging=undefined
        this.settings={}
        this.objects_window.clear()
        for(const id in this.windows)this.windows[id].reset()
        this.update_properties_window()
        this.update_settings_window()
        this.camera.position=v2.zero()
        this.camera.zoom=1
        this.free_cam()
    }

    get_setting(name:string):any{
        return this.settings[name]??this.settings_default[name]
    }

    get roots():EditorObject[]{
        return this.editor_list.filter((o)=>!o.editor_parent)
    }
    create_object(type:string,data?:Record<string,any>,init?:(obj:EditorObject)=>void,parent?:EditorObject,index?:number):EditorObject|undefined{
        const def=this.editor_defs[type]
        if(!def)return
        if(parent&&!parent.editor_children)return
        const obj=def.make() as EditorObject
        obj.editor_def=def
        obj.editor_data={...def.data(),...(data??{})}
        if(def.children)obj.editor_children=[]
        for(const c of def.components)obj.add_component(c)
        this.add_object(obj,Layers.Normal)
        this.editor_list.push(obj)
        if(parent){
            obj.editor_parent=parent
            if(index===undefined)parent.editor_children!.push(obj)
            else parent.editor_children!.splice(index,0,obj)
        }
        obj.editor_tree=this.objects_window.add(obj,parent?.editor_subtree)
        init?.(obj)
        obj.emit_event(editor_events.update)
        parent?.emit_event(editor_events.children_modify)
        return obj
    }
    spawn_object(type:string,data?:Record<string,any>,parent?:EditorObject){
        return this.create_object(type,data,(obj)=>obj.emit_event(editor_events.spawn),parent)
    }
    remove_object(obj:EditorObject){
        for(const c of [...obj.editor_children??[]])this.remove_object(c)
        if(this.selected===obj)this.select(undefined)
        const idx=this.editor_list.indexOf(obj)
        if(idx!==-1)this.editor_list.splice(idx,1)
        const parent=obj.editor_parent
        if(parent){
            const i=parent.editor_children!.indexOf(obj)
            if(i!==-1)parent.editor_children!.splice(i,1)
            obj.editor_parent=undefined
        }
        obj.editor_tree?.remove()
        obj.destroy()
        parent?.emit_event(editor_events.children_modify)
    }
    clone_object(obj:EditorObject,parent:EditorObject|undefined=obj.editor_parent):EditorObject|undefined{
        const index=parent&&parent===obj.editor_parent?parent.editor_children!.indexOf(obj)+1:undefined
        return this.create_object(obj.editor_def.id_string,structuredClone(obj.editor_data),(ret)=>{
            for(const c of obj.editor_children??[])this.clone_object(c,ret)
        },parent,index)
    }
    rebuild_object(obj:EditorObject){
        const selected=this.selected===obj
        const parent=obj.editor_parent
        const index=parent?parent.editor_children!.indexOf(obj):undefined
        const ret=this.create_object(obj.editor_def.id_string,obj.editor_data,(ret)=>{
            for(const c of obj.editor_children??[])this.clone_object(c,ret)
        },parent,index)
        this.remove_object(obj)
        if(selected)this.select(ret)
        return ret
    }
    encode_object(stream:Stream,obj:EditorObject){
        stream.write_string(obj.editor_def.id_string)
        obj.emit_event(editor_events.encode,stream)
        if(obj.editor_children)stream.write_array(obj.editor_children,(c)=>this.encode_object(stream,c),2)
    }
    decode_object(stream:Stream,parent?:EditorObject){
        const type=stream.read_string()
        if(!this.editor_defs[type])throw new Error(`Unknown editor object "${type}"`)
        return this.create_object(type,undefined,(obj)=>{
            obj.emit_event(editor_events.decode,stream)
            if(obj.editor_children)stream.read_array(()=>this.decode_object(stream,obj),2)
        },parent)
    }
    select(obj?:EditorObject){
        if(this.selected!==obj){
            this.selected?.emit_event(editor_events.unselect)
            this.selected=obj
            obj?.emit_event(editor_events.select)
        }
        this.update_properties_window()
    }

    mouse_world():Vec2{
        const c=this.app.renderer.canvas.getBoundingClientRect()
        const r=this.camera.get_rect()
        const m=v2(this.mouse_screen.x-c.left,this.mouse_screen.y-c.top)
        return v2(r.min.x+m.x/c.width*(r.max.x-r.min.x),r.min.y+m.y/c.height*(r.max.y-r.min.y))
    }
    to_mouse_position(elem:HTMLElement){
        elem.style.left=this.mouse_screen.x+"px"
        elem.style.top=this.mouse_screen.y+"px"
    }
    create_menu(){
        const menu=new SMDE_Menu()
        menu.className="editor-menu"
        return menu
    }
    open_menu(){
        this.menu?.remove()
        const menu=this.create_menu()
        this.ui_root.appendChild(menu)
        this.to_mouse_position(menu)
        this.menu=menu
        return menu
    }
    object_menu(obj:EditorObject){
        const menu=this.open_menu()
        menu.add_option("Select",()=>this.select(obj))
        obj.emit_event(editor_events.menu,menu)
        menu.add_option("Clone",()=>this.select(this.clone_object(obj)))
        menu.add_option("Delete",()=>this.remove_object(obj))
    }
    make_context_menu():SMDE_Menu{
        const menu=this.create_menu()

        const fm=this.create_menu()
        fm.add_option("Save",()=>this.save())
        fm.add_option("Load",()=>this.load())
        const em=this.create_menu()
        const copy=async(name:string,make:()=>string)=>{
            try{
                await navigator.clipboard.writeText(make())
                alert(`${name} code copied.`)
            }catch(err){
                alert(`Export failed: ${(err as Error).message}`)
            }
        }
        em.add_option("Collider",()=>copy("Collider",()=>this.make_building().collider?.generate_code()??""))
        em.add_option("Building",()=>copy("Building",()=>building_to_string(this.make_building())))
        fm.add_submenu("Export",em)
        fm.add_option("Reset",()=>this.clear())
        menu.add_submenu("File",fm)

        const wm=this.create_menu()
        wm.add_option("Objects",()=>this.windows["objects"].open())
        wm.add_option("Properties",()=>{
            this.windows["properties"].open()
            this.update_properties_window()
        })
        wm.add_option("Settings",()=>this.windows["settings"].open())
        menu.add_submenu("Windows",wm)
        menu.add_option("Close",()=>{
            this.app.scene=this.app.menu_scene
        })
        return menu
    }

    build_settings(parent:HTMLElement,defs:SettingDef[],get:(name:string)=>any,set:(name:string,val:any)=>void){
        parent.innerHTML=""
        for(const def of defs){
            parent.appendChild(build_setting_input(def,this.app.translation,def.var?get(def.var):undefined,{
                on_change:(val:any)=>{
                    if(def.var!==undefined)set(def.var,val)
                },
            }))
        }
    }
    update_properties_window(){
        const parent=this.windows["properties"]?.elem.content
        if(!parent)return
        const obj=this.selected
        if(!obj){
            parent.innerHTML="<h2 class=\"span-text-base\">No object selected</h2>"
            return
        }
        const defs=obj.emit_event_arg_sequence(editor_events.properties,[]) as SettingDef[]
        this.build_settings(parent,[{type:"h2",name:obj.editor_def.name},...defs],(n)=>obj.editor_data[n],(n,v)=>{
            obj.editor_data[n]=typeof v==="string"&&v.trim()!==""&&Number.isFinite(Number(v))?Number(v):v
            obj.emit_event(editor_events.update)
        })
    }
    settings_defs():SettingDef[]{
        return [
            {type:"h1",name:"Initial"},
            {type:"input",name:"Name",var:"name"},
            {type:"input",name:"Textures",var:"textures"},
            {type:"button",name:"Reload",on_click:()=>this.reload_sources()},
            {type:"input",name:"Snap",var:"snap"},
            {type:"h1",name:"Building"},
            {type:"input",name:"ID String",var:"b.id_string"},
            {type:"toggle",can_disable:true,name:"No Collisions",var:"b.no_collisions"},
            {type:"toggle",can_disable:true,name:"No Projectiles Collision",var:"b.no_projectiles_collision"},
            {type:"toggle",can_disable:true,name:"Reflect Bullets",var:"b.reflect_bullets"},
            {type:"toggle",can_disable:true,name:"Is Ghost",var:"b.is_ghost"},
        ]
    }
    update_settings_window(){
        this.build_settings(this.windows["settings"].elem.content,this.settings_defs(),(n)=>this.get_setting(n),(n,v)=>{
            this.settings[n]=v
        })
    }

    async reload_sources(){
        const textures=String(this.get_setting("textures")).split(",").map((t)=>t.trim().replace(/^["']|["']$/g,"")).filter((t)=>t!=="")
        await this.app.load_resources(textures)
        for(const obj of this.editor_list){
            obj.emit_event(editor_events.reload)
            obj.emit_event(editor_events.update)
        }
    }

    make_building():BuildingDef{
        const b:BuildingDef={
            id_string:this.get_setting("b.id_string"),
            generate:{},
            no_collisions:this.get_setting("b.no_collisions"),
            no_projectiles_collision:this.get_setting("b.no_projectiles_collision"),
            reflect_bullets:this.get_setting("b.reflect_bullets"),
            is_ghost:this.get_setting("b.is_ghost"),
        }
        for(const obj of this.editor_list)obj.emit_event(editor_events.export,b)
        return b
    }

    encode(stream:Stream){
        stream.write_string_sized(".SMDE",5)
        stream.write_uint32(3)
        stream.write_array(Object.keys(this.windows),(id)=>{
            const elem=this.windows[id].elem
            const rect=elem.getBoundingClientRect()
            const invisible=elem.style.display==="none"
            stream.write_string(id)
            stream.write_boolean_group(invisible)
            if(!invisible){
                stream.write_int16(rect.left)
                    .write_int16(rect.top)
                    .write_uint16(rect.width)
                    .write_uint16(rect.height)
            }
        })
        stream.write_array(this.roots,(obj)=>this.encode_object(stream,obj),2)
        this.encode_settings(stream)
    }
    encode_settings(stream:Stream){
        const st=this.settings
        const toggles=["b.no_collisions","b.no_projectiles_collision","b.reflect_bullets","b.is_ghost"]
        stream.write_boolean_group2(
            st.name!==undefined,
            st.textures!==undefined,
            st["b.id_string"]!==undefined,
            st.snap!==undefined,
            ...toggles.map((t)=>st[t]!==undefined),
            ...toggles.map((t)=>!!st[t]),
        )
        if(st.name!==undefined)stream.write_string(st.name)
        if(st.textures!==undefined)stream.write_string(st.textures,2)
        if(st["b.id_string"]!==undefined)stream.write_string(st["b.id_string"])
        if(st.snap!==undefined)stream.write_float64(Number(st.snap)||0)
    }
    decode_settings(stream:Stream){
        const flags=stream.read_boolean_group2()
        const toggles=["b.no_collisions","b.no_projectiles_collision","b.reflect_bullets","b.is_ghost"]
        const st:Record<string,any>={}
        if(flags[0])st.name=stream.read_string()
        if(flags[1])st.textures=stream.read_string(2)
        if(flags[2])st["b.id_string"]=stream.read_string()
        if(flags[3])st.snap=stream.read_float64()
        toggles.forEach((t,i)=>{
            if(flags[4+i])st[t]=flags[8+i]
        })
        this.settings=st
    }
    decode(stream:Stream){
        if(stream.read_string_sized(5)!==".SMDE")throw new Error("Invalid editor file")
        const version=stream.read_uint32()
        if(version!==3)throw new Error(`Unsupported editor file version ${version}`)
        this.clear()
        stream.read_array(()=>{
            const id=stream.read_string()
            const [invisible]=stream.read_boolean_group()
            const elem=this.windows[id]?.elem
            const rect=invisible?undefined:[stream.read_int16(),stream.read_int16(),stream.read_uint16(),stream.read_uint16()]
            if(!elem)return
            elem.style.display=invisible?"none":""
            if(rect){
                elem.style.left=rect[0]+"px"
                elem.style.top=rect[1]+"px"
                elem.set_size(rect[2],rect[3])
            }
        })
        stream.read_array(()=>this.decode_object(stream),2)
        this.decode_settings(stream)
        this.update_settings_window()
        return this.reload_sources()
    }

    async save(name:string=this.get_setting("name"),path:string=sources.save.editor_path){
        const stream=new DynamicStream()
        this.encode(stream)
        const data=stream.data.slice(0,stream.length)
        const file=name+sources.save.editor_extension
        if(is_binary){
            if(!this.app.fs)throw new Error("File system unavailable")
            if(!await this.app.fs.exist(path))await this.app.fs.make_dir(path)
            await this.app.fs.write_fileb(`${path}/${file}`,data)
        }else{
            download_file(file,data)
        }
    }
    async load(source?:string|ArrayBuffer|Uint8Array){
        if(source===undefined){
            const input=document.createElement("input")
            input.type="file"
            input.accept=sources.save.editor_extension
            input.onchange=async()=>{
                const file=input.files?.[0]
                if(file)await this.load(await file.arrayBuffer())
            }
            input.click()
            return
        }
        if(typeof source==="string"){
            const fs=this.app.fs
            if(!fs)throw new Error("File system unavailable")
            source=await fs.read_fileb(source)
        }
        const stream=source instanceof Uint8Array?new StaticStream(source.buffer as ArrayBuffer,source.byteOffset,source.byteLength):new StaticStream(source)
        await this.decode(stream)
    }

    on_key_down(key:Key,element?:HTMLElement){
        if(this.app.scene!==this)return
        const in_ui=!!element&&this.ui_root.contains(element)
        const typing=element instanceof HTMLInputElement||element instanceof HTMLTextAreaElement||element instanceof HTMLSelectElement
        switch(key){
            case Key.Mouse_Left:{
                if(this.menu&&!this.menu.hover){
                    this.menu.remove()
                    this.menu=undefined
                }
                if(!this.context_menu.hover)this.context_menu.style.display="none"
                if(in_ui)return
                const pos=this.mouse_world()
                let hit:EditorObject|undefined=this.selected?.editor_hit(pos)?this.selected:undefined
                if(!hit)for(let i=this.editor_list.length-1;i>=0;i--){
                    if(this.editor_list[i].editor_hit(pos)){
                        hit=this.editor_list[i]
                        break
                    }
                }
                this.select(hit)
                this.dragging=hit?pos:undefined
                this.drag_applied=v2.zero()
                this.drag_moved=false
                break
            }
            case Key.Mouse_Right:
                if(in_ui)return
                this.context_menu.style.display=""
                this.to_mouse_position(this.context_menu)
                break
            case Key.C:
                if(!typing&&this.selected)this.select(this.clone_object(this.selected))
                break
            case Key.Delete:
                if(!typing&&this.selected)this.remove_object(this.selected)
                break
        }
    }

    music_loading:boolean=false
    music?:Sound|Promise<Sound>
    stop_music(){
        const c=this.app.sounds.controllers["music"]
        c?.set?.(undefined)
        if(this.music!==undefined){
            if(!this.music_loading&&(this.music as Sound).id)this.app.resources.unload_sound((this.music as Sound).id)
        }
        this.music=undefined
        this.music_loading=false
    }
    play_music(){
        this.stop_music()
        this.music_loading=true
        const c=this.app.sounds.controllers["music"]

        this.music=this.app.resources.load_sound("__music",{src:random.choose(sources.editor_musics)})
        this.music.then((v)=>{
            this.music_loading=false
            if(this.music){
                this.music=v
                c?.set?.(this.music,{on_complete:this.play_music.bind(this),volume:0.5})
            }else{
                this.app.resources.unload_sound(v.id)
            }
        })
    }

    override on_set(){
        super.on_set()
        HideElement(this.game_ui)
        ShowElement(this.ui_root)
        this.reload_sources()

        this.play_music()
    }
    override on_unset(){
        super.on_unset()
        HideElement(this.ui_root)
        ShowElement(this.game_ui)
        this.menu?.remove()
        this.menu=undefined
        this.dragging=undefined

        this.stop_music()
    }

    override update(dt:number){
        if(this.dragging&&this.selected){
            const snap=Number(this.get_setting("snap"))||0
            const total=v2.sub(this.mouse_world(),this.dragging)
            const target=snap>0?v2(Math.round(total.x/snap)*snap,Math.round(total.y/snap)*snap):total
            const delta=v2.sub(target,this.drag_applied)
            if(delta.x!==0||delta.y!==0){
                this.drag_applied=target
                this.selected.emit_event(editor_events.move,delta)
                this.round_data(this.selected)
                this.selected.emit_event(editor_events.update)
                this.drag_moved=true
            }
        }
        ClientScene2D.prototype.update.call(this,dt,false,true)
    }
    round_data(obj:EditorObject){
        const data=obj.editor_data
        for(const k in data){
            const v=data[k]
            if(v&&typeof v==="object"&&typeof v.x==="number"&&typeof v.y==="number")data[k]=v2(Math.round(v.x*10000)/10000,Math.round(v.y*10000)/10000)
        }
        for(const c of obj.editor_children??[]){
            this.round_data(c)
            c.emit_event(editor_events.update)
        }
    }
    override draw(dt:number){
        const cam=this.camera
        this.app.renderer.clear()
        cam.full_canvas()
        cam.draw(dt,this.app.resources)
        this.objects.render(dt)
        this.draw_editor()
        cam.render()
    }
    draw_editor(){
        const ctx=this.camera.ctx
        const matrix=this.camera.viewport_camera_matrix
        const r=this.camera.get_rect()
        if(r.max.x-r.min.x<300){
            ctx.begin_path()
            ctx.grid(Math.floor(r.min.x),Math.floor(r.min.y),Math.ceil(r.max.x),Math.ceil(r.max.y),1)
            ctx.stroke_color=ColorM.hex("#ffffff22")
            ctx.line_width=0.03
            ctx.stroke(matrix)
        }
        ctx.begin_path()
        ctx.circle(v2.zero(),0.2)
        ctx.fill_color=ColorM.hex("#fff8")
        ctx.fill(matrix)
        for(const obj of this.editor_list)obj.emit_event(editor_events.draw,ctx,matrix,obj===this.selected)
    }
}
