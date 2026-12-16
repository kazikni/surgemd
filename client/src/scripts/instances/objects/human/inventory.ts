import { Stream } from "common/engine/core.ts";
import { type GameDefinition } from "common/scripts/definitions/game_defs.ts";
import { type GameItem } from "common/scripts/definitions/game_defs.ts";
import { type BackpackDef } from "common/scripts/definitions/items/backpacks.ts";
import { GameItemType } from "common/scripts/definitions/utils.ts";
import { InventoryDisplay } from "common/scripts/others/constants.ts";

export interface ClientInventorySlot{
    index:number
    group:ClientInventoryGroup
    item?:GameItem
    count:number
    is_default:boolean
    skin?:number
    ammo?:number
    health?:number
}
export interface ClientInventoryGroup{
    index:number
    id:string
    type:string
    display:InventoryDisplay
    hand:boolean
    slots:ClientInventorySlot[]
    amounts:Record<string,number>
    includes:GameItem[]
    selected?:GameItem
}

export class ClientInventory{
    definitions:GameDefinition
    groups:ClientInventoryGroup[]=[]
    slots:ClientInventorySlot[]=[]
    hand_index:number=-1

    infinity_ammo:boolean=false
    extended_capacity:boolean=false
    hold_ammo:boolean=true
    changed:boolean=false

    constructor(definitions:GameDefinition){
        this.definitions=definitions
    }

    get hand_slot():ClientInventorySlot|undefined{
        return this.slots[this.hand_index]
    }
    get hand_slots():ClientInventorySlot[]{
        return this.slots.filter((s)=>s.group.hand&&s.group.type==="change")
    }
    get item_slots():ClientInventorySlot[]{
        return this.slots.filter((s)=>s.group.type==="normal")
    }
    get equipment_slots():ClientInventorySlot[]{
        return this.slots.filter((s)=>s.group.type==="change"&&!s.group.hand)
    }
    groups_by_display(display:InventoryDisplay):ClientInventoryGroup[]{
        return this.groups.filter((g)=>g.display===display)
    }
    get backpack():BackpackDef|undefined{
        for(const s of this.slots){
            if(s.item?.item_type===GameItemType.backpack&&s.count>0)return s.item as BackpackDef
        }
        return undefined
    }
    item_limit(def:GameItem):number{
        const backpack=this.backpack
        if(backpack&&backpack.max[def.id_string]!==undefined)return backpack.max[def.id_string]
        return this.definitions.backpacks.getFromStringSafe("null_pack")?.max[def.id_string]??15
    }

    clear(){
        this.groups.length=0
        this.slots.length=0
        this.hand_index=-1
    }
    private reindex(){
        this.slots.length=0
        for(const g of this.groups){
            for(const s of g.slots){
                s.index=this.slots.length
                this.slots.push(s)
            }
        }
    }
    private decode_group(stream:Stream){
        const g=this.groups[stream.read_uint8()]
        if(g.type==="amount"){
            g.amounts={}
            stream.read_array(()=>{
                const def=this.definitions.game_items.valueNumber[stream.read_uint16()]
                g.amounts[def.id_string]=stream.read_float32()
            },2)
        }else if(g.type==="include"){
            g.includes=stream.read_array(()=>this.definitions.game_items.valueNumber[stream.read_uint16()],1)
            const sel=stream.read_int16()
            g.selected=sel>=0?this.definitions.game_items.valueNumber[sel]:undefined
        }else{
            const count=stream.read_uint8()
            while(g.slots.length>count)g.slots.pop()
            while(g.slots.length<count)g.slots.push({index:0,group:g,count:0,is_default:false})
            this.reindex()
        }
    }
    private decode_slot(stream:Stream){
        const s=this.slots[stream.read_uint16()]
        const [has_item,is_default,has_skin]=stream.read_boolean_group()
        if(!has_item){
            if(s){
                s.item=undefined
                s.count=0
                s.is_default=false
                s.skin=undefined
            }
            return
        }
        const def=this.definitions.game_items.valueNumber[stream.read_uint16()]
        const count=stream.read_float32()
        const skin=has_skin?stream.read_uint8():undefined
        let ammo:number|undefined
        let health:number|undefined
        switch(def.item_type){
            case GameItemType.gun:
                ammo=stream.read_uint16()
                break
            case GameItemType.helmet:
            case GameItemType.vest:
            case GameItemType.backpack:
            case GameItemType.accessory:{
                const [has_health]=stream.read_boolean_group()
                if(has_health)health=stream.read_float32()
                break
            }
        }
        if(!s)return
        s.item=def
        s.count=count
        s.is_default=is_default
        s.skin=skin
        s.ammo=ammo
        s.health=health
    }
    decode(stream:Stream){
        const [full]=stream.read_boolean_group()
        if(full){
            this.clear()
            stream.read_array(()=>{
                this.groups.push({
                    index:this.groups.length,
                    id:stream.read_string(1),
                    type:stream.read_string(1),
                    display:stream.read_uint8() as InventoryDisplay,
                    hand:stream.read_boolean_group()[0],
                    slots:[],
                    amounts:{},
                    includes:[],
                })
            },1)
        }
        const groups=stream.read_array(()=>this.decode_group(stream),1)
        const slots=stream.read_array(()=>this.decode_slot(stream),2)
        const hand_index=stream.read_int16()
        const [infinity_ammo,extended_capacity,hold_ammo]=stream.read_boolean_group()
        this.changed=full||groups.length>0||slots.length>0||hand_index!==this.hand_index||infinity_ammo!==this.infinity_ammo||extended_capacity!==this.extended_capacity||hold_ammo!==this.hold_ammo
        this.hand_index=hand_index
        this.infinity_ammo=infinity_ammo
        this.extended_capacity=extended_capacity
        this.hold_ammo=hold_ammo
    }
}
