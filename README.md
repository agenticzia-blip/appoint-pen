# Inkveil

Inkveil runs as a Windows tray pen. The packaged app starts at Windows sign in after its first launch.

| Control | Action |
| --- | --- |
| Ctrl+Shift+P or triple left click | Turn drawing on or off with the shortcut, or start drawing with a triple click |
| Hold A, R, E or L while drawing | Draw an arrow, rectangle, ellipse or straight line |
| Ctrl+Shift+Comma or tray → Mini settings | Choose a color, width and pen style |
| Hold Ctrl | Use the app underneath the pen, including Ctrl+scroll zoom |
| Ctrl+T | Place a text insertion point at the pointer and start typing |
| Mini settings → Move or edit text | Move or edit existing text |
| Double click while drawing | Hide the pen and keep annotations |
| Ctrl+Z / twice quickly | Undo one annotation / clear all annotations |

Triple click works across the desktop while drawing is off. Use the tray menu to quit Inkveil.

## Windows release

Run `npm run build` and then `./scripts/package-desktop.ps1` in PowerShell to package the app. The GitHub workflow publishes a Windows ZIP when a version tag such as `v2.1.0` is pushed.

Hey mate build me an app which i can download to my pc a pen which i can use to do annotations but that pen must be do something first the bar which you create it must there must be no bar wiht cammmad only pen in and remove when it comes to colour changing and shit we can got to windows system area and do from there. the men must be minimalist 

 Ctrl + Shift + PToggle Drawing Mode ON / OFF (when OFF, clicks and scrolls pass through to your desktop apps)Double-click (while drawing)Exit Drawing Mode (drawn lines & text stay on screen)Ctrl + TEnter Text Mode (click anywhere to type; drag ⋮⋮ Move to move, drag ↘ to resize, click ✕ or press Delete/Backspace when empty to remove)Ctrl + ZUndo last stroke or text box (works even after hiding the bar) when we double click so the pen must be remove this is another cammad to get rid from them and yeah thanks build it donot consume much credits and do the releases thing on github as well or do let me know how that's gonna be

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/2a19e744-97d6-4515-b17e-8f96faf1d1cd).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
