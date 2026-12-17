import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { minutos } from "../lib/calculos";
import { RE_PLACA, normPlaca } from "../lib/validacao";
import { OBRAS } from "./Conferencia";
import type { Dados, Saida } from "../lib/tipos";
import { salvar as salvarCadastro } from "../lib/cadastros";
import { modoDemo } from "../lib/supabase";
import { useQueryClient } from "@tanstack/react-query";

const hora = z.string().regex(/^\d{2}:\d{2}$/, "HH:MM");
const esquema = z.object({
  data: z.string().min(10, "Informe a data"),
  numero_nota: z.string().regex(/^\d+$/, "Só números"),
  placa: z.string().transform(normPlaca).refine((p) => RE_PLACA.test(p), "Placa inválida (ABC-1D23 ou ABC-1234)"),
  hora_inicial: hora,
  hora_final: hora,
  peso_t: z.coerce.number().min(5, "Mínimo 5 t").max(40, "Máximo 40 t"),
  cliente_codigo: z.string().min(1, "Escolha o cliente"),
  destino: z.string().min(2, "Informe o destino"),
  obra_destino: z.string().optional(),
  motorista: z.string().optional(),
  empresa: z.string().optional(),
}).refine((v) => (minutos(v.hora_final) ?? 0) > (minutos(v.hora_inicial) ?? 0), { path: ["hora_final"], message: "Fim deve ser depois do início" });

type Entrada = z.input<typeof esquema>;
type Valores = z.output<typeof esquema>;

/** Formulário rápido do apontador (celular, uma mão, botões grandes) */
export default function FormSaida({ dados, dataPadrao, onFechar, onSalvar, gravando }: {
  dados: Dados; dataPadrao: string; onFechar(): void; onSalvar(s: Saida): Promise<void>; gravando: boolean;
}) {
  const ultima = [...dados.saidas].filter((s) => /^\d+$/.test(s.numero_nota)).sort((a, b) => +b.numero_nota - +a.numero_nota)[0];
  const { register, handleSubmit, watch, setError, formState: { errors } } = useForm<Entrada, unknown, Valores>({
    resolver: zodResolver(esquema),
    defaultValues: { data: dataPadrao, numero_nota: ultima ? String(+ultima.numero_nota + 1) : "", cliente_codigo: "", destino: "" },
  });
  const qc = useQueryClient();
  const niemaia = dados.clientes.find((c) => c.codigo === watch("cliente_codigo"))?.e_niemaia;
  const placaDigitada = normPlaca(watch("placa") ?? "");
  const placaNova = RE_PLACA.test(placaDigitada) && !dados.veiculos.some((x) => normPlaca(x.placa) === placaDigitada);

  const enviar = handleSubmit(async (v) => {
    if (dados.saidas.some((s) => s.numero_nota === v.numero_nota)) {
      setError("numero_nota", { message: "Nota já lançada" }); return;
    }
    // placa nova: cadastra o veículo antes, para a carga ficar vinculada ao cadastro
    if (placaNova && !modoDemo) {
      if (!v.motorista?.trim()) { setError("motorista", { message: "Informe o motorista da placa nova" }); return; }
      try {
        await salvarCadastro("veiculos", { placa: v.placa, motorista: v.motorista.trim().toUpperCase(), empresa: v.empresa?.trim().toUpperCase() || null, tipo: "cacamba", proprio: false });
        qc.invalidateQueries({ queryKey: ["cad"] });
      } catch (e) { setError("placa", { message: (e as Error).message }); return; }
    }
    const { motorista: _m, empresa: _e, ...carga } = v;
    await onSalvar({ id: crypto.randomUUID(), ...carga, motorista: _m || dados.veiculos.find((x) => normPlaca(x.placa) === v.placa)?.motorista || null, obra_destino: niemaia ? v.obra_destino || null : null, origem: "manual", status: "aprovado" } as Saida);
  });

  const campo = (nome: keyof Entrada, rotulo: string, p: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className="rotulo">{rotulo}</span>
      <input {...register(nome)} {...p} className="campo mt-1 py-3 text-base" />
      {errors[nome] && <span className="text-xs text-erro">{String(errors[nome]?.message)}</span>}
    </label>
  );

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center" onClick={onFechar} role="dialog" aria-modal="true" aria-label="Nova carga">
      <motion.form initial={{ y: 40 }} animate={{ y: 0 }} onClick={(e) => e.stopPropagation()} onSubmit={enviar}
        className="card max-h-[92dvh] w-full max-w-lg overflow-auto rounded-b-none !bg-asfalto-900 p-5 sm:rounded-2xl" aria-label="Nova carga">
        <div className="mb-4 flex items-center"><h2 className="text-lg font-extrabold text-white">Nova carga</h2>
          <button type="button" onClick={onFechar} className="btn-sec ml-auto px-2" aria-label="Fechar"><X size={16} /></button></div>
        <div className="grid grid-cols-2 gap-3">
          {campo("data", "Data", { type: "date" })}
          {campo("numero_nota", "Nº nota", { inputMode: "numeric" as const })}
          {campo("placa", "Placa", { list: "placas", autoCapitalize: "characters" })}
          {campo("peso_t", "Peso (t)", { inputMode: "decimal" as const, step: "0.01", type: "number" })}
          {campo("hora_inicial", "Hora inicial", { type: "time" })}
          {campo("hora_final", "Hora final", { type: "time" })}
          {placaNova && <div className="col-span-2 rounded-xl border border-sinal/30 bg-sinal/5 p-3">
            <p className="mb-2 text-xs text-sinal">Placa {placaDigitada} não está cadastrada. Ela será cadastrada junto com a carga.</p>
            <div className="grid grid-cols-2 gap-3">{campo("motorista", "Motorista")}{campo("empresa", "Empresa")}</div>
          </div>}
          <label className="col-span-2 block"><span className="rotulo">Cliente</span>
            <select {...register("cliente_codigo")} className="campo mt-1 py-3 text-base">
              <option value="">Escolha…</option>{dados.clientes.map((c) => <option key={c.codigo} value={c.codigo}>{c.nome}</option>)}
            </select>
            {errors.cliente_codigo && <span className="text-xs text-erro">{errors.cliente_codigo.message}</span>}
          </label>
          <div className="col-span-2">{campo("destino", "Destino (cidade/UF)", { placeholder: "MARTINS/RN" })}</div>
          {niemaia && (
            <label className="col-span-2 block"><span className="rotulo">Obra NIEMAIA</span>
              <select {...register("obra_destino")} className="campo mt-1 py-3 text-base">
                <option value="">a definir</option>{OBRAS.map((o) => <option key={o}>{o}</option>)}
              </select>
            </label>
          )}
        </div>
        <datalist id="placas">{dados.veiculos.map((v) => <option key={v.placa} value={v.placa}>{v.motorista ?? ""}</option>)}</datalist>
        <button className="btn-primario mt-5 w-full py-4 text-base" disabled={gravando}>{gravando ? "Gravando…" : "Lançar carga"}</button>
      </motion.form>
    </motion.div>
  );
}
