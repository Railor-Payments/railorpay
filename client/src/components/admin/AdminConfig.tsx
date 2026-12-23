import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { Page } from "@/components/desk/Page";
import { Blank, Failed, Pane, RowsWait } from "@/components/desk/parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { day } from "./AdminLists";

interface GlobalConfig {
  id: string;
  key: string;
  value: string;
  description: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export function AdminConfig() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editingConfig, setEditingConfig] = useState<GlobalConfig | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [open, setOpen] = useState(false);

  const { data: configs = [], isLoading, isError, refetch } = useQuery<GlobalConfig[]>({
    queryKey: ["/api/admin/config"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/admin/config");
      if (!response.ok) throw new Error("Failed to fetch config");
      return await response.json();
    },
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editingConfig) return;
      const response = await apiRequest("PUT", `/api/admin/config/${editingConfig.key}`, {
        value: editValue,
        description: editDescription,
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to update config");
      }
      return await response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/config"] });
      toast({
        title: "Configuration updated",
        description: "System setting has been successfully updated",
      });
      setOpen(false);
      setEditingConfig(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to update",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleEdit = (config: GlobalConfig) => {
    setEditingConfig(config);
    setEditValue(config.value);
    setEditDescription(config.description || "");
    setOpen(true);
  };

  return <Page title="Configuration" subtitle="Each value changes the live system for everyone.">
    <Pane flush>{isLoading ? <RowsWait/> : isError ? <Failed retry={() => void refetch()}>Settings could not load.</Failed>
      : !configs.length ? <Blank icon={SlidersHorizontal} title="No settings yet"/>
      : <div className="sheet"><Table>
        <TableHeader><TableRow><TableHead>Key</TableHead><TableHead>Value</TableHead><TableHead>About</TableHead><TableHead>Updated</TableHead><TableHead className="text-right"><span className="sr-only">Edit</span></TableHead></TableRow></TableHeader>
        <TableBody>{configs.map(config => <TableRow key={config.id}>
          <TableCell data-full="true"><code className="!text-[var(--text)] break-all">{config.key}</code></TableCell>
          <TableCell className="max-w-[300px] truncate" title={config.value}>{config.value}</TableCell>
          <TableCell data-full="true" className="text-[var(--text-2)]">{config.description}</TableCell>
          <TableCell className="whitespace-nowrap text-[var(--text-2)]">{day(config.updatedAt)}</TableCell>
          <TableCell data-end="true" className="text-right"><Button variant="outline" size="sm" onClick={() => handleEdit(config)}>Edit</Button></TableCell>
        </TableRow>)}</TableBody>
      </Table></div>}</Pane>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent>
      <DialogHeader><DialogTitle>Edit setting</DialogTitle><DialogDescription><code>{editingConfig?.key}</code></DialogDescription></DialogHeader>
      <form className="form" onSubmit={event => { event.preventDefault(); updateMutation.mutate(); }}>
        <label className="grid gap-2 text-[.9375rem] font-medium">Value<Textarea rows={4} className="font-mono" value={editValue} onChange={event => setEditValue(event.target.value)}/></label>
        <label className="grid gap-2 text-[.9375rem] font-medium">About<Input value={editDescription} onChange={event => setEditDescription(event.target.value)}/></label>
        <div className="dlg-foot"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={updateMutation.isPending}>{updateMutation.isPending ? "Saving…" : "Save"}</Button></div>
      </form>
    </DialogContent></Dialog>
  </Page>;
}
