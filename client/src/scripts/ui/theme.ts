import { ColorM } from "common/engine/core.ts";
import { type Application } from "../main/app.ts";

export function apply_ui_theme(app:Application,element:HTMLElement){
    const primary=app.get_theme_color("primary")
    element.style.setProperty("--ui-theme-primary",primary)
    element.style.setProperty("--ui-theme-secondary",app.get_theme_color("secondary"))
    element.style.setProperty("--ui-theme-tertiary",app.get_theme_color("tertiary"))
    element.style.setProperty("--ui-theme-positive",app.get_theme_color("positive"))
    element.style.setProperty("--ui-theme-negative",app.get_theme_color("negative"))
    element.style.setProperty("--ui-theme-special",app.get_theme_color("special"))
    element.style.setProperty("--ui-panel-background",ColorM.rgba2hex(ColorM.mult_rgba(ColorM.hex(app.get_theme_color("secondary")),1,1,1,0.4)))
    element.style.setProperty("--ui-panel-border",`0.2vh solid ${primary}`)
    element.style.setProperty("--ui-panel-box-shadow",app.save.settings.get_var("ui_simple_mode")?"":`0 0 0.5vh ${primary}`)
}
