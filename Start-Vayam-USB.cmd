@echo off
cd /d "%~dp0"
node frontend\usb-test.mjs
if errorlevel 1 pause
