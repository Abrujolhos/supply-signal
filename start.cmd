@echo off
rem Starts the app from this folder (needs Node.js and `npm install`). For a PC without Node, use `npm run package`.
start "Supply Signal" /min node "%~dp0scripts\launch.mjs"
