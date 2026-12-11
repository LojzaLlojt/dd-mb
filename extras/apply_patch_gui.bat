@echo off
rem Double-click this file to open a GUI for applying the Grafikon templates patch.
rem No command-line arguments needed — pick the Grafikon folder from the dialog that opens.
rem Uses "powershell" (Windows PowerShell 5.1, built into Windows 10/11) rather than "pwsh"
rem (PowerShell 7+), which isn't installed on every machine. -Sta is required for WinForms.
powershell -NoProfile -ExecutionPolicy Bypass -Sta -WindowStyle Hidden -File "%~dp0apply_patch_gui.ps1"
