import { GameItemType } from "common/scripts/definitions/utils.ts";
import { InventoryDisplay, type InventoryChangeContext, type InventoryGroupDef } from "./inventory.ts";

export function equipment_can_change(ctx:InventoryChangeContext):boolean{
    if(ctx.slot.free)return true
    if(ctx.group.def.hand)return true
    const old=ctx.old?.def as {level?:number}|undefined
    const level=(ctx.def as {level?:number}).level
    if(old?.level===undefined||level===undefined)return ctx.old?.def!==ctx.def
    return level>old.level
}
export function melee_can_change(ctx:InventoryChangeContext):boolean{
    if(ctx.slot.free)return true
    return ctx.inventory.hand_slots[ctx.inventory.hand_index]===ctx.slot
}

export function HumanInventoryLayout():InventoryGroupDef[]{
    return [
        {
            id:"melee",
            type:"change",
            display:InventoryDisplay.Weapon,
            accept:[GameItemType.melee],
            hand:true,
            replace:"first",
            default:"fist",
            can_change:melee_can_change
        },
        {
            id:"guns",
            type:"change",
            count:2,
            display:InventoryDisplay.Weapon,
            accept:[GameItemType.gun],
            hand:true,
            replace:"hand",
        },
        {
            id:"ammo",
            type:"amount",
            display:InventoryDisplay.Amount,
            accept:[GameItemType.ammo],
        },
        {
            id:"scopes",
            type:"include",
            display:InventoryDisplay.Scope,
            accept:[GameItemType.scope],
            default:"eyes_vision",
        },
        {
            id:"items",
            type:"normal",
            display:InventoryDisplay.Items,
            accept:[GameItemType.consumible,GameItemType.grenade],
            hand:true,
            get_count:(inventory)=>inventory.backpack?.slots??4,
        },
        {
            id:"helmet",
            type:"change",
            display:InventoryDisplay.Equipament,
            accept:[GameItemType.helmet],
            can_change:equipment_can_change,
        },
        {
            id:"vest",
            type:"change",
            display:InventoryDisplay.Equipament,
            accept:[GameItemType.vest],
            can_change:equipment_can_change,
        },
        {
            id:"backpack",
            type:"change",
            display:InventoryDisplay.Equipament,
            accept:[GameItemType.backpack],
            default:"null_pack",
            can_change:equipment_can_change,
            on_change:(ctx)=>ctx.inventory.refresh(),
        },
        {
            id:"accessory",
            type:"change",
            display:InventoryDisplay.Accessory,
            accept:[GameItemType.accessory],
            can_auto_change(ctx){
                return false
            }
        },
        //Extra Accessorys
        {
            id:"accessorys",
            type:"include",
            display:InventoryDisplay.None,
            accept:[GameItemType.accessory],
            manual:true,
            droppable:false,
        }
    ]
}

export function SimpleEnemyInventoryLayout():InventoryGroupDef[]{
    return [
        {
            id:"weapon",
            type:"change",
            display:InventoryDisplay.Weapon,
            accept:[GameItemType.melee,GameItemType.gun],
            hand:true,
            replace:"first",
            default:"fist",
        },
        {
            id:"ammo",
            type:"amount",
            display:InventoryDisplay.Amount,
            accept:[GameItemType.ammo],
        },
    ]
}
