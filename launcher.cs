// Lanceur Blackjack Coaching. Recompiler avec build-exe.bat.
// Ouvre index.html dans sa propre fenêtre (Chrome ou Edge en mode application, sans barre de navigateur).
using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

static class Launcher
{
    [STAThread]
    static void Main()
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        string page = Path.Combine(dir, "index.html");
        if (!File.Exists(page))
        {
            MessageBox.Show("index.html introuvable a cote de l executable.", "Blackjack Coaching", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        string url = new Uri(page).AbsoluteUri;
        // Profil dédié : la fenêtre garde sa taille et ne se mélange pas aux onglets du navigateur.
        string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BlackjackCoaching");
        string args = "--app=\"" + url + "\" --window-size=1440,900 --user-data-dir=\"" + profile + "\" --autoplay-policy=no-user-gesture-required";

        string[] browsers = {
            Path.Combine(Environment.GetEnvironmentVariable("ProgramFiles") ?? "", @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(Environment.GetEnvironmentVariable("ProgramFiles(x86)") ?? "", @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(Environment.GetEnvironmentVariable("ProgramFiles(x86)") ?? "", @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetEnvironmentVariable("ProgramFiles") ?? "", @"Microsoft\Edge\Application\msedge.exe"),
        };
        foreach (string exe in browsers)
        {
            if (!File.Exists(exe)) continue;
            Process.Start(new ProcessStartInfo(exe, args) { UseShellExecute = false });
            return;
        }
        Process.Start(page); // dernier recours : navigateur par défaut
    }
}
