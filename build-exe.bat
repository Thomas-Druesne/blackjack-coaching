@echo off
rem Recompile "Blackjack Coaching.exe" depuis launcher.cs avec le compilateur C# fourni par Windows.
cd /d "%~dp0"
C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /target:winexe /win32icon:assets\logo.ico /out:"Blackjack Coaching.exe" launcher.cs
