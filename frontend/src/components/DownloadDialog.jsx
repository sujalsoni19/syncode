import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

function DownloadDialog({
  open,
  onOpenChange,
  defaultName,
  extension,
  onDownload,
}) {
  const [name, setName] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault(); // stop the page reloading
    const clean = name.replace(/[\\/:*?"<>|]/g, "").trim(); // not allowed in file names
    onDownload(`${clean || defaultName}.${extension}`);
    setName("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-zinc-800 bg-zinc-900 text-zinc-100">
        <DialogHeader>
          <DialogTitle>Download code (.{extension})</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={defaultName}
          />
          <Button type="submit">Download</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default DownloadDialog;
