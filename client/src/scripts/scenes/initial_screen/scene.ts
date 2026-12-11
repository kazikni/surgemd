import { Scene } from "common/engine/core.ts"
import { type Application } from "../../main/app.ts"

export class InitialScreenScene extends Scene {
    declare app: Application

    video_source:string
    fade_time:number=250

    elem: HTMLDivElement = document.createElement("div")
    video: HTMLVideoElement = document.createElement("video")
    source: HTMLSourceElement = document.createElement("source")

    private finished = false
    private finish_resolve?: () => void
    private finish_promise?: Promise<void>

    constructor(video_source:string){
        super()
        this.video_source=video_source
    }

    override on_init(): void {
        this.elem.id = "initial-screen"
        this.video.id = "intro-video"

        this.elem.style.opacity = "0"
        this.elem.style.transition = `opacity ${this.fade_time}ms`

        this.video.autoplay = false
        this.video.playsInline = true
        this.video.preload = "auto"
        this.video.controls = false
        this.video.muted = true
        this.video.removeAttribute("controls")
        this.video.disablePictureInPicture = true
        this.video.setAttribute("controlslist", "nofullscreen nodownload noplaybackrate")
        this.video.setAttribute("disablepictureinpicture", "")
        this.video.setAttribute("playsinline", "")
        this.video.setAttribute("webkit-playsinline", "")

        this.source.src = this.video_source
        this.source.type = "video/mp4"

        this.video.appendChild(this.source)
        this.elem.appendChild(this.video)

        this.video.addEventListener("ended", this.on_finish)
        this.video.addEventListener("error", this.on_finish)
    }

    private on_finish = (): void => {
        if (this.finished) return
        this.finished = true
        this.finish_resolve?.()
    }

    async show(): Promise<void> {
        this.finished = false
        this.finish_promise = new Promise<void>((resolve) => this.finish_resolve = resolve)

        this.video.currentTime = 0
        this.elem.style.opacity = "0"
        if (!this.elem.isConnected) document.body.appendChild(this.elem)
        void this.elem.offsetWidth
        this.elem.style.opacity = "1"

        try {
            await this.video.play()
        } catch {
            this.on_finish()
        }
    }

    async finish(): Promise<void> {
        await this.finish_promise
        this.elem.style.opacity = "0"
        await new Promise<void>((resolve) => setTimeout(resolve, this.fade_time))
        this.video.pause()
    }

    skip(): void {
        this.on_finish()
    }

    override on_set(): void {
        if (!this.elem.isConnected) document.body.appendChild(this.elem)
    }

    override on_unset(): void {
        this.on_finish()
        this.video.pause()
        this.elem.remove()
    }
}