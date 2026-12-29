/** The exit codes of the script below that say why nothing went. */
export const NO_BIN = 3;
export const NOT_KEPT = 4;

/**
 * Puts the paths that it reads into the Recycle Bin. `SendToRecycleBin` of .NET deletes for good, and says that all went
 * well, what is larger than the bin or on a disk whose bin is switched off. So this asks Windows about each:
 *
 * - What can be unplugged, or is on another computer, has no bin.
 * - What is larger than the bin is found by the setting of that.
 * - Where the bin is off, `PreDeleteItem` gets no 0x80 (`TSF_DELETE_RECYCLE_IF_POSSIBLE`).
 * - What neither knows of, the flag 0x4000 (`FOF_WANTNUKEWARNING`) stops with a question on that computer. Nobody may be
 *   there to answer it: then the time is up, and the file is still where it was.
 */
export const RECYCLE = `$ErrorActionPreference = "Stop"
[Console]::InputEncoding = [Text.Encoding]::UTF8
$paths = [Console]::In.ReadToEnd() | ConvertFrom-Json
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Runtime.InteropServices;
[ComImport, Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellItem {}
// Every method in its place, and with what it takes only those that a deletion calls.
[ComImport, Guid("04b0f1a7-9490-44bc-96e1-4296a31252e2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ISink {
  [PreserveSig] int StartOperations();
  [PreserveSig] int FinishOperations(int result);
  [PreserveSig] int PreRename();
  [PreserveSig] int PostRename();
  [PreserveSig] int PreMove();
  [PreserveSig] int PostMove();
  [PreserveSig] int PreCopy();
  [PreserveSig] int PostCopy();
  [PreserveSig] int PreDeleteItem(uint flags, IntPtr item);
  [PreserveSig] int PostDeleteItem(uint flags, IntPtr item, int result, IntPtr made);
  [PreserveSig] int PreNew();
  [PreserveSig] int PostNew();
  [PreserveSig] int UpdateProgress(uint total, uint done);
  [PreserveSig] int ResetTimer();
  [PreserveSig] int PauseTimer();
  [PreserveSig] int ResumeTimer();
}
[ComImport, Guid("947aab5f-0a5c-4c13-b4d6-4bf7836fc9f8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IFileOperation {
  uint Advise(ISink sink);
  void Unadvise(uint cookie);
  void SetOperationFlags(uint flags);
  void SetProgressMessage();
  void SetProgressDialog();
  void SetProperties();
  void SetOwnerWindow();
  void ApplyPropertiesToItem();
  void ApplyPropertiesToItems();
  void RenameItem();
  void RenameItems();
  void MoveItem();
  void MoveItems();
  void CopyItem();
  void CopyItems();
  void DeleteItem(IShellItem item, IntPtr sink);
  void DeleteItems();
  void NewItem();
  [PreserveSig] int PerformOperations();
  [return: MarshalAs(UnmanagedType.Bool)] bool GetAnyOperationsAborted();
}
public class Bin : ISink {
  bool notKept;
  int failed;
  public int StartOperations() { return 0; }
  public int FinishOperations(int result) { return 0; }
  public int PreRename() { return 0; }
  public int PostRename() { return 0; }
  public int PreMove() { return 0; }
  public int PostMove() { return 0; }
  public int PreCopy() { return 0; }
  public int PostCopy() { return 0; }
  public int PreDeleteItem(uint flags, IntPtr item) {
    if ((flags & 0x80) != 0) return 0;
    notKept = true;
    return unchecked((int)0x80004004);
  }
  public int PostDeleteItem(uint flags, IntPtr item, int result, IntPtr made) {
    if (result < 0) failed = result;
    return 0;
  }
  public int PreNew() { return 0; }
  public int PostNew() { return 0; }
  public int UpdateProgress(uint total, uint done) { return 0; }
  public int ResetTimer() { return 0; }
  public int PauseTimer() { return 0; }
  public int ResumeTimer() { return 0; }
  // What is left of this many bytes. It stops where nothing is, and does not follow links.
  public static long Left(FileSystemInfo one, long most) {
    var file = one as FileInfo;
    if (file != null) return most - file.Length;
    if ((one.Attributes & FileAttributes.ReparsePoint) != 0) return most;
    foreach (var inside in ((DirectoryInfo)one).EnumerateFileSystemInfos()) {
      if (most <= 0) break;
      most = Left(inside, most);
    }
    return most;
  }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(string path, IntPtr context, ref Guid id, out IShellItem item);
  public static int Take(string[] paths) {
    var id = typeof(IShellItem).GUID;
    var kind = Type.GetTypeFromCLSID(new Guid("3ad05575-8857-4850-9277-11b85bdb8e09"));
    foreach (var path in paths) {
      var bin = new Bin();
      var work = (IFileOperation)Activator.CreateInstance(kind);
      // FOFX_RECYCLEONDELETE, the question about what is not kept, and no other window.
      work.SetOperationFlags(0x00080000 | 0x4000 | 0x0614);
      work.Advise(bin);
      IShellItem item;
      SHCreateItemFromParsingName(path, IntPtr.Zero, ref id, out item);
      work.DeleteItem(item, IntPtr.Zero);
      var result = work.PerformOperations();
      if (bin.notKept) return ${NOT_KEPT};
      if (result < 0 || bin.failed < 0 || work.GetAnyOperationsAborted()) return 1;
    }
    return 0;
  }
}
'@
foreach ($path in $paths) {
  $root = [IO.Path]::GetPathRoot($path)
  if (([IO.DriveInfo]$root).DriveType -ne "Fixed") { exit ${NO_BIN} }
  $volume = (mountvol $root /L | Out-String) -replace '(?s).*Volume(\\{.*?\\}).*', '$1'
  $bin = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\BitBucket\\Volume\\$volume"
  $most = (Get-ItemProperty -LiteralPath $bin -ErrorAction SilentlyContinue).MaxCapacity
  if ($null -eq $most) { continue }
  if ([Bin]::Left((Get-Item -LiteralPath $path -Force), [long]$most * 1MB) -le 0) { exit ${NOT_KEPT} }
}
exit [Bin]::Take([string[]]@($paths))`;
