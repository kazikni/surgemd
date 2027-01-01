import { SignalManager } from "../../core/math/utils.ts"
import { v2, Vec2 } from "../../core/math/vec2.ts"
import { type Camera2D } from "../2d/camera.ts";
export enum Key {
    A = 0,
    B,
    C,
    D,
    E,
    F,
    G,
    H,
    I,
    J,  
    K,
    L,
    M,
    N,
    O,
    P,
    Q,
    R,
    S,
    T,
    U,
    V,
    W,
    X,
    Y,
    Z,

    Number_0,
    Number_1,
    Number_2,
    Number_3,
    Number_4,
    Number_5,
    Number_6,
    Number_7,
    Number_8,
    Number_9,

    Numpad_0,
    Numpad_1,
    Numpad_2,
    Numpad_3,
    Numpad_4,
    Numpad_5,
    Numpad_6,
    Numpad_7,
    Numpad_8,
    Numpad_9,

    Escape,
    Enter,
    Backspace,
    Space,
    Delete,
    Tab,

    LShift,
    RShift,

    LCtrl,
    RCtrl,

    LALT,
    RALT,

    Arrow_Up,
    Arrow_Down,
    Arrow_Left,
    Arrow_Right,

    Mouse_Left,
    Mouse_Middle,
    Mouse_Right,

    Mouse_Wheel_Up,
    Mouse_Wheel_Down,

    Mouse_Option1,
    Mouse_Option2,
}
export const KeyNames: Record<number, Key> = {
    65: Key.A,
    66: Key.B,
    67: Key.C,
    68: Key.D,
    69: Key.E,
    70: Key.F,
    71: Key.G,
    72: Key.H,
    73: Key.I,
    74: Key.J,
    75: Key.K,
    76: Key.L,
    77: Key.M,
    78: Key.N,
    79: Key.O,
    80: Key.P,
    81: Key.Q,
    82: Key.R,
    83: Key.S,
    84: Key.T,
    85: Key.U,
    86: Key.V,
    87: Key.W,
    88: Key.X,
    89: Key.Y,
    90: Key.Z,

    48: Key.Number_0,
    49: Key.Number_1,
    50: Key.Number_2,
    51: Key.Number_3,
    52: Key.Number_4,
    53: Key.Number_5,
    54: Key.Number_6,
    55: Key.Number_7,
    56: Key.Number_8,
    57: Key.Number_9,

    96: Key.Numpad_0,
    97: Key.Numpad_1,
    98: Key.Numpad_2,
    99: Key.Numpad_3,
    100: Key.Numpad_4,
    101: Key.Numpad_5,
    102: Key.Numpad_6,
    103: Key.Numpad_7,
    104: Key.Numpad_8,
    105: Key.Numpad_9,

    27: Key.Escape,
    13: Key.Enter,
    8: Key.Backspace,
    32: Key.Space,
    46: Key.Delete,
    9: Key.Tab,

    16: Key.LShift,
    17: Key.LCtrl,
    18: Key.LALT,

    38: Key.Arrow_Up,
    40: Key.Arrow_Down,
    37: Key.Arrow_Left,
    39: Key.Arrow_Right,

    1000: Key.Mouse_Left,
    1001: Key.Mouse_Middle,
    1002: Key.Mouse_Right,
    1003: Key.Mouse_Option1,
    1004: Key.Mouse_Option2,

    1101: Key.Mouse_Wheel_Up,
    1102: Key.Mouse_Wheel_Down,
}
export enum GamepadButtonID {
    A = 0,
    B = 1,
    X = 2,
    Y = 3,

    L1 = 4,
    R1 = 5,
    L2 = 6,
    R2 = 7,

    Select = 8,
    Start = 9,

    L3 = 10,
    R3 = 11,

    DPAD_Up = 12,
    DPAD_Down = 13,
    DPAD_Left = 14,
    DPAD_Right = 15,

    Home = 16
}
export interface InputAction {
    keys: number[]
    buttons: number[]
}
export interface AxisData {
    up: string
    down: string
    left: string
    right: string

    old: Vec2

    gamepad: "left" | "right"
}
export enum InputEventType {
    KeyDown = "keydown",
    KeyUp = "keyup",

    ActionDown = "actiondown",
    ActionUp = "actionup",

    Axis = "axis",

    MouseMove = "mousemove",

    ControllerChanged="controller_changed"
}
export type InputKeyEvent = {
    type: InputEventType.KeyDown | InputEventType.KeyUp
    key: number
    element?:HTMLElement
}
export type InputActionEvent = {
    type: InputEventType.ActionDown | InputEventType.ActionUp
    action: string
    element?:HTMLElement
}
export type InputAxisEvent = {
    type: InputEventType.Axis
    action: string
    value: Vec2
}
export type InputMouseMoveEvent = {
    type: InputEventType.MouseMove
    position: Vec2
    delta: Vec2
}
export type InputControllerChanged = {
    type: InputEventType.ControllerChanged
    connected:boolean
}
export type InputEvent = InputKeyEvent|InputActionEvent|InputAxisEvent|InputMouseMoveEvent|InputControllerChanged
export class InputManager {
    element!:HTMLElement
    listener = new SignalManager()

    focus = true

    camera?:Camera2D

    pressed = new Set<number>()
    down = new Set<number>()
    adown = new Set<string>()
    up = new Set<number>()
    aup = new Set<string>()
    key_elements:Record<number,HTMLElement>={}

    gamepad_pressed = new Set<number>()
    gamepad_down = new Set<number>()
    gamepad_up = new Set<number>()
    private wheel_pressed = new Set<number>()

    actions: Record<string, InputAction> = {}

    default_actions: Record<string, InputAction> = {}

    active_actions = new Set<string>()

    axis: Record<string, AxisData> = {}

    real_mouse_position = v2.zero()
    mouse_position = v2.zero()
    old_mouse_position = v2.zero()
    mouse_delta = v2.zero()

    controller_active:boolean=false

    left_stick = v2.zero()
    right_stick = v2.zero()

    mouse_emulation_changed:boolean=true
    mouse_emulation=false
    _old_mouse_emulation?:boolean
    virtual_mouse=v2.zero()

    private previous_gamepads = new Map<number,{buttons: boolean[],axes: number[]}>()
    
    resolve_input_wait?:()=>void


    static key_name(key:Key):string{
        return Key[key]?.replace(/^Number_/,"").replaceAll("_"," ")??""
    }

    constructor(camera?:Camera2D) {
        this.camera=camera
    }
    bind(canvas: HTMLCanvasElement,elem: HTMLElement = document.body) {
        this.element=canvas
        elem.tabIndex = 1
        elem.addEventListener("keydown",this.on_key_down())
        elem.addEventListener("keyup",this.on_key_up())
        elem.addEventListener("mousedown",this.on_mouse_down())
        elem.addEventListener("mouseup",this.on_mouse_up())
        elem.addEventListener("wheel",this.on_wheel(),{passive: false})
        elem.addEventListener("pointermove",this.on_pointer_move.bind(this))
    }
    emit(event: InputEvent) {
        this.listener.emit(event.type, event)
        this.listener.emit("input_event",event)
    }
    private on_key_down(){
        return (e: KeyboardEvent) => {
            if (!this.focus) return
            const key = KeyNames[e.keyCode]
            if (key === undefined) return
            if (!this.pressed.has(key)) {
                this.down.add(key)
                this.emit({type: InputEventType.KeyDown,key,element:e.target as HTMLElement})
            }
            this.pressed.add(key)
        }
    }
    private on_key_up(){
        return (e: KeyboardEvent) => {
            const key = KeyNames[e.keyCode]
            if (key === undefined) return
            this.pressed.delete(key)
            this.up.add(key)
            this.emit({type: InputEventType.KeyUp,key,element:e.target as HTMLElement})
        }
    }
    private on_mouse_down(){
        return (e: MouseEvent) => {
            if (!this.focus) return
            const key = KeyNames[e.button + 1000]
            if (key === undefined) return
            if (!this.pressed.has(key)) {
                this.down.add(key)
                this.emit({type: InputEventType.KeyDown,key,element:e.target as HTMLElement})
                this.key_elements[key]=e.target as HTMLElement
            }
            this.pressed.add(key)
        }
    }
    private on_mouse_up(){
        return (e: MouseEvent) => {
            const key = KeyNames[e.button + 1000]
            if (key === undefined) return
            this.pressed.delete(key)
            this.up.add(key)
            this.emit({type: InputEventType.KeyUp,key,element:e.target as HTMLElement})
            delete this.key_elements[key]
        }
    }
    private on_wheel(){
        return (e: WheelEvent) => {
            if (!this.focus) {
                return
            }
            const key=e.deltaY<0?Key.Mouse_Wheel_Up:Key.Mouse_Wheel_Down
            this.wheel_pressed.add(key)

            this.pressed.add(key)
            this.down.add(key)
            this.up.add(key)

            this.emit({type: InputEventType.KeyDown,key,element:e.target as HTMLElement})
            this.emit({type: InputEventType.KeyUp,key,element:e.target as HTMLElement})
            this.key_elements[key]=e.target as HTMLElement
        }
    }
    private on_pointer_move(e: PointerEvent) {
        if(!this.focus||!this.element)return
        const rect=this.element.getBoundingClientRect()
        this.real_mouse_position = v2(e.clientX-rect.left,e.clientY-rect.top)

        if(!this.camera)return
        const canvas = this.camera.renderer.canvas
        const scale = v2(canvas.width / rect.width,canvas.height / rect.height)

        this.mouse_position=v2.mul(this.real_mouse_position, scale)

        this.emit({
            type: InputEventType.MouseMove,
            position: this.world_mouse_position,
            delta: this.mouse_delta
        })
    }
    get world_mouse_position(): Vec2 {
        if(!this.camera)return this.mouse_position
        const canvas = this.camera.renderer.canvas
        return v2(
            this.mouse_position.x / canvas.width * this.camera.width,
            this.mouse_position.y / canvas.height * this.camera.height
        )
    }
    camera_pos(camera: Camera2D): Vec2 {
        return v2.add(v2.scale(this.world_mouse_position,camera.zoom),camera.position)
    }
    private update_gamepads() {
        const pads = navigator.getGamepads()
        let connected=false
        for(const pad of pads){
            if (!pad) continue
            connected=true
            let prev=this.previous_gamepads.get(pad.index)
            if (!prev) {
                prev = {
                    buttons: pad.buttons.map(
                        v => v.pressed
                    ),
                    axes: [...pad.axes]
                }
                this.previous_gamepads.set(pad.index,prev)
            }
            for(let i = 0;i < pad.buttons.length;i++){
                const current=pad.buttons[i].pressed
                const old=prev.buttons[i] ?? false
                if (current && !old) {
                    this.gamepad_pressed.add(i)
                    this.gamepad_down.add(i)
                } else if (!current && old) {
                    this.gamepad_pressed.delete(i)
                    this.gamepad_up.add(i)
                }
            }
            if (pad.axes.length >= 2) {
                this.left_stick=v2(pad.axes[0],pad.axes[1])
                const len=v2.len(this.left_stick)
                if(len<=0.15)this.left_stick=v2.zero()
            }
            if (pad.axes.length >= 4) {
                this.right_stick=v2(pad.axes[2],pad.axes[3])
                const len=v2.len(this.right_stick)
                if(len<=0.15)this.right_stick=v2.zero()
            }
            this.previous_gamepads.set(
                pad.index,
                {
                    buttons: pad.buttons.map(
                        v => v.pressed
                    ),
                    axes: [...pad.axes]
                }
            )
        }
        if(connected!==this.controller_active){
            this.controller_active=connected
            this.emit({
                type:InputEventType.ControllerChanged,
                connected
            })
        }
    }
    update_virtual_mouse(dt:number){
        this.mouse_emulation_changed=false

        if(this._old_mouse_emulation===undefined||this._old_mouse_emulation!==this.mouse_emulation){
            this._old_mouse_emulation=this.mouse_emulation
            this.mouse_emulation_changed=true
        }

        if(!this.mouse_emulation)return

        const canvas=this.camera!.renderer.canvas
        const rect=canvas.getBoundingClientRect()
        const speed=2000

        this.virtual_mouse.x+=this.right_stick.x*speed*dt
        this.virtual_mouse.y+=this.right_stick.y*speed*dt

        this.virtual_mouse.x=Math.max(0,Math.min(canvas.width,this.virtual_mouse.x))
        this.virtual_mouse.y=Math.max(0,Math.min(canvas.height,this.virtual_mouse.y))

        this.mouse_position=this.virtual_mouse

        const clientX=rect.left+this.virtual_mouse.x*(rect.width/canvas.width)
        const clientY=rect.top+this.virtual_mouse.y*(rect.height/canvas.height)

        const target=document.elementFromPoint(clientX,clientY)

        if(this.right_stick.x!==0||this.right_stick.y!==0){
            target?.dispatchEvent(new MouseEvent("mousemove",{
                bubbles:true,
                clientX,
                clientY
            }))
        }

        if(this.gamepad_down.has(GamepadButtonID.A)){
            target?.dispatchEvent(new MouseEvent("mousedown",{
                bubbles:true,
                button:0,
                clientX,
                clientY
            }))
        }

        if(this.gamepad_up.has(GamepadButtonID.A)){
            target?.dispatchEvent(new MouseEvent("mouseup",{
                bubbles:true,
                button:0,
                clientX,
                clientY
            }))

            target?.dispatchEvent(new MouseEvent("click",{
                bubbles:true,
                button:0,
                clientX,
                clientY
            }))
        }
    }
    registerAction(name: string,action: InputAction) {
        this.actions[name]=structuredClone(action)
        if (!this.default_actions[name]) {
            this.default_actions[name]=structuredClone(action)
        }
    }
    unregisterAction(name: string) {
        delete this.actions[name]
        this.active_actions.delete(name)
    }
    resetAction(name: string) {
        const def=this.default_actions[name]
        if (!def)return
        this.actions[name]=structuredClone(def)
    }
    resetAllActions() {
        this.actions = structuredClone(this.default_actions)
    }
    add_axis(id: string,up: string,down: string,left: string,right: string,gamepad:"left"|"right"="left") {
        this.axis[id] = {
            up,
            down,
            left,
            right,
            old: v2(0, 0),
            gamepad
        }
    }

    keyPress(key: number): boolean {
        return this.pressed.has(key)
    }
    keyDown(key: number): boolean {
        return this.down.has(key)
    }
    keyUp(key: number): boolean {
        return this.up.has(key)
    }
    action_pressed(action: InputAction): {key:number,button:number}|undefined {
        for (const k of action.keys) {
            if(this.pressed.has(k)) {
                return {key:k,button:-1}
            }
        }
        for (const b of action.buttons) {
            if(this.gamepad_pressed.has(b)) {
                return {button:b,key:-1}
            }
        }
        return
    }
    action_id_pressed(id: string): boolean {
        const action = this.actions[id]
        if (!action) return false
        return this.action_pressed(action)!==undefined
    }
    wait_for_action(action: string): Promise<void> {
        return new Promise((resolve) => {
            const fn=(e?:InputActionEvent) => {
                if(e&&(e.type!==InputEventType.ActionDown||e.action !== action)){
                    return
                }
                this.listener.off(InputEventType.ActionDown,fn)
                this.resolve_input_wait=undefined
                resolve()
            }
            this.resolve_input_wait=fn
            this.listener.on(InputEventType.ActionDown,fn)
        })
    }
    wait_for_key(key:Key): Promise<void> {
        return new Promise((resolve) => {
            const fn=(e?: InputKeyEvent) => {
                if(e&&(e.type!==InputEventType.KeyDown||e.key!==key))return
                this.listener.off(InputEventType.KeyDown,fn)
                this.resolve_input_wait=undefined
                resolve()
            }
            this.resolve_input_wait=fn
            this.listener.on(InputEventType.KeyDown,fn)
        })
    }
    wait_for_any_key(): Promise<number> {
        return new Promise(resolve => {
            const fn=(e?:InputKeyEvent) => {
                if(e&&(e.type!==InputEventType.KeyDown)){
                    return
                }
                this.listener.off(InputEventType.KeyDown,fn)
                this.resolve_input_wait=undefined
                resolve(e?.key??Key.A)
            }
            this.resolve_input_wait=fn
            this.listener.on(InputEventType.KeyDown,fn)
        })
    }

    tick(dt:number) {
        this.gamepad_down.clear()
        this.gamepad_up.clear()
        this.adown.clear()
        this.aup.clear()
        this.update_gamepads()
        for(const id in this.axis) {
            const axis = this.axis[id]
            let mov = v2(
                this.action_id_pressed(
                    axis.left
                )
                    ? -1
                    : this.action_id_pressed(
                          axis.right
                      )
                    ? 1
                    : 0,

                this.action_id_pressed(
                    axis.up
                )
                    ? -1
                    : this.action_id_pressed(
                          axis.down
                      )
                    ? 1
                    : 0
            )

            const analog =
                axis.gamepad === "left"
                    ? this.left_stick
                    : this.right_stick

            if(analog.x !== 0||analog.y !== 0){
                mov = analog
            }
            if (!v2.is(mov, axis.old)) {
                axis.old = mov
                this.emit({
                    type: InputEventType.Axis,
                    action: id,
                    value: mov
                })
            }
        }
        this.update_virtual_mouse(dt)
        for(const action in this.actions) {
            const pressed=this.action_pressed(this.actions[action])
            const active=this.active_actions.has(action)
            if (pressed&&!active){
                this.active_actions.add(action)
                this.emit({
                    type: InputEventType.ActionDown,
                    action,
                    element:this.key_elements[pressed.key]
                })
                this.adown.add(action)
            }else if(!pressed&&active){
                this.active_actions.delete(action)
                this.emit({
                    type: InputEventType.ActionUp,
                    action,
                })
                this.aup.add(action)
            }
        }
        for(const key of this.wheel_pressed) {
            this.pressed.delete(key)
        }
        this.mouse_delta = v2.sub(this.mouse_position,this.old_mouse_position)
        this.old_mouse_position=this.mouse_position
        this.wheel_pressed.clear()
        this.down.clear()
        this.up.clear()
    }

    clear() {
        this.pressed.clear()

        this.down.clear()
        this.adown.clear()
        this.up.clear()
        this.aup.clear()

        this.gamepad_pressed.clear()
        this.wheel_pressed.clear()

        this.active_actions.clear()

        this.left_stick = v2(0, 0)
        this.right_stick = v2(0, 0)
    }
    private action_equals(a: InputAction,b: InputAction): boolean {
        if(a.keys.length !== b.keys.length) {
            return false
        }
        if (a.buttons.length !==b.buttons.length) {
            return false
        }

        for(let i = 0;i < a.keys.length;i++) {
            if (a.keys[i] !== b.keys[i]) {
                return false
            }
        }
        for(let i = 0;i < a.buttons.length;i++) {
            if(a.buttons[i]!==b.buttons[i]) {
                return false
            }
        }
        return true
    }
    saveConfig(): Record<string,InputAction> {
        const out: Record<string,InputAction> = {}
        for (const k in this.actions) {
            const current=this.actions[k]
            const def=this.default_actions[k]
            if(!def) {
                out[k]=structuredClone(current)
                continue
            }
            if(!this.action_equals(current,def)){
                out[k]=structuredClone(current)
            }
        }
        return out
    }
    loadConfig(config: Record<string,InputAction>) {
        this.resetAllActions()
        for (const k in config) {
            this.actions[k]=structuredClone(config[k])
        }
    }
    action_to_string(name:string):string{
        return this.actions[name].keys.map(k=>Key[k]).join(", ")
    }
}