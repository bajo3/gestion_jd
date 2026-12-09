import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CurrencyInput } from "@/components/shared/CurrencyInput";
import { FormField } from "@/components/shared/FormField";
import { useObjectState } from "@/hooks/useObjectState";
import { useDocumentWorkflow } from "@/hooks/useDocumentWorkflow";
import { useSharedFlow, type FlowCommit } from "@/hooks/useSharedFlow";
import { localIsoDate, parseNumberish } from "@/lib/utils";
import { amountToLetters, generateReciboPdf } from "@/pdf/reciboPdf";
import { DniScanButton } from "@/components/documents/DniScanButton";
import { GenerateDocumentButton } from "@/components/documents/GenerateDocumentButton";
import { commitReceiptNumber, getNextReceiptNumber } from "@/services/receiptCounterService";
import { consumeDocumentDraft } from "@/services/documentDraftService";
import type { ReciboFormValues } from "@/types/forms";
import { DocumentContextBar, DocumentPage, DocumentPersistenceStatus, FormGrid, FormSection } from "./documentUtils";

// Se arma al abrir cada recibo: numero y fecha del momento, no de cuando se cargo la pagina.
const freshRecibo = (): ReciboFormValues => ({
  reciboNro: getNextReceiptNumber(),
  fecha: localIsoDate(),
  tipo: "SEÑA",
  duplicado: "si",
  cliente: "",
  doc: "",
  domicilio: "",
  localidad: "",
  concepto: "",
  moneda: "ARS",
  monto: "",
  montoLetras: "",
  forma: "Efectivo",
  detallePago: "",
  vehiculo: "",
  vehiculoDominio: "",
  obs: "",
});

export function ReciboPage() {
  const [initialState] = useState(freshRecibo);
  const [values, form] = useObjectState(initialState);
  const workflow = useDocumentWorkflow("recibo");
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [documentId, setDocumentId] = useState(params.get("documentId"));
  const [generated, setGenerated] = useState(false);

  const flow = useSharedFlow("recibo", workflow, values, form.replace);
  const syncRef = useRef<FlowCommit | null>(null);

  useEffect(() => {
    if (workflow.saved?.data) form.replace({ ...initialState, ...(workflow.saved.data as Partial<typeof initialState>) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflow.saved]);

  useEffect(() => {
    const draft = consumeDocumentDraft<ReciboFormValues>("recibo");
    if (draft) {
      form.replace({ ...initialState, ...draft, reciboNro: draft.reciboNro ?? initialState.reciboNro });
    }
  }, [form, initialState]);

  useEffect(() => {
    const amount = parseNumberish(values.monto);
    if (!Number.isNaN(amount)) {
      form.set("montoLetras", amountToLetters(amount, values.moneda));
    }
  }, [form, values.monto, values.moneda]);

  // Nuevo recibo para el mismo cliente y auto: numero y fecha nuevos, importe y concepto en blanco.
  // Antes solo cambiaba la URL: quedaba el numero anterior y "Generar" pisaba el documento ya guardado.
  function startNewReceipt() {
    const fresh = freshRecibo();
    form.replace({
      ...values,
      reciboNro: fresh.reciboNro,
      fecha: fresh.fecha,
      concepto: "",
      monto: "",
      montoLetras: "",
      detallePago: "",
      obs: "",
    });
    setDocumentId(null);
    setGenerated(false);
    syncRef.current = null;
    const next = new URLSearchParams();
    ["clientId", "operationId", "vehicleId"].forEach((key) => {
      const value = params.get(key);
      if (value) next.set(key, value);
    });
    next.set("newDocument", String(Date.now()));
    navigate(`/recibo?${next.toString()}`);
  }

  return (
    <DocumentPage title="Recibo" description="Recibo de seña o pago con correlativo local y opcion de duplicado.">
      <DocumentContextBar client={flow.client} operation={flow.operation} />
      {flow.banner}
      <DocumentPersistenceStatus loading={workflow.loading} mode={workflow.mode} error={workflow.error} />
      <FormSection title="Datos del recibo">
        <FormGrid columns="md:grid-cols-2 xl:grid-cols-4">
          <FormField label="N° de recibo">
            <Input value={values.reciboNro} readOnly />
          </FormField>
          <FormField label="Fecha">
            <Input type="date" value={values.fecha} onChange={(event) => form.set("fecha", event.target.value)} />
          </FormField>
          <FormField label="Tipo">
            <Select value={values.tipo} onChange={(event) => form.set("tipo", event.target.value)}>
              <option value="SEÑA">Seña</option>
              <option value="PAGO TOTAL">Pago total</option>
              <option value="PAGO">Pago</option>
            </Select>
          </FormField>
          <FormField label="Duplicado">
            <Select value={values.duplicado} onChange={(event) => form.set("duplicado", event.target.value as "si" | "no")}>
              <option value="si">Si</option>
              <option value="no">No</option>
            </Select>
          </FormField>
        </FormGrid>
      </FormSection>

      <FormSection title="Quien paga">
        <DniScanButton
          onRead={(dni) => {
            form.set("cliente", dni.nombreCompleto);
            form.set("doc", dni.dni);
          }}
        />
        <FormGrid>
          <FormField label="Apellido y nombre / Razon social">
            <Input value={values.cliente} onChange={(event) => form.set("cliente", event.target.value)} />
          </FormField>
          <FormField label="DNI / CUIT">
            <Input value={values.doc} onChange={(event) => form.set("doc", event.target.value)} />
          </FormField>
          <FormField label="Domicilio">
            <Input value={values.domicilio} onChange={(event) => form.set("domicilio", event.target.value)} />
          </FormField>
          <FormField label="Localidad / Provincia">
            <Input value={values.localidad} onChange={(event) => form.set("localidad", event.target.value)} />
          </FormField>
        </FormGrid>
        <FormField label="Concepto / detalle">
          <Textarea value={values.concepto} onChange={(event) => form.set("concepto", event.target.value)} />
        </FormField>
      </FormSection>

      <FormSection title="Importe y vehiculo">
        <FormGrid>
          <FormField label="Moneda">
            <Select value={values.moneda} onChange={(event) => form.set("moneda", event.target.value as ReciboFormValues["moneda"])}>
              <option value="ARS">Pesos (ARS)</option>
              <option value="USD">Dólares (USD)</option>
            </Select>
          </FormField>
          <FormField label={`Monto (${values.moneda})`}>
            <CurrencyInput value={values.monto} onChange={(value) => form.set("monto", value)} />
          </FormField>
          <FormField label="En letras">
            <Input value={values.montoLetras} onChange={(event) => form.set("montoLetras", event.target.value)} />
          </FormField>
          <FormField label="Forma de pago">
            <Select value={values.forma} onChange={(event) => form.set("forma", event.target.value)}>
              <option>Efectivo</option>
              <option>Transferencia</option>
              <option>Tarjeta</option>
              <option>Deposito</option>
              <option>Otro</option>
            </Select>
          </FormField>
          <FormField label="Detalle del pago">
            <Input value={values.detallePago} onChange={(event) => form.set("detallePago", event.target.value)} />
          </FormField>
          <FormField label="Marca y modelo">
            <Input value={values.vehiculo} onChange={(event) => form.set("vehiculo", event.target.value)} />
          </FormField>
          <FormField label="Dominio">
            <Input value={values.vehiculoDominio} onChange={(event) => form.set("vehiculoDominio", event.target.value.toUpperCase())} />
          </FormField>
        </FormGrid>
        <FormField label="Observaciones">
          <Textarea value={values.obs} onChange={(event) => form.set("obs", event.target.value)} />
        </FormField>
      </FormSection>

      <div className="flex flex-wrap justify-end gap-3">
        <GenerateDocumentButton
          documentType="recibo"
          values={values}
          onGenerate={async () => {
            const result = await flow.commit(values, { documentId, newDocument: !documentId });
            syncRef.current = result;
            const pdf = await generateReciboPdf(values);
            if (result.document) setDocumentId(result.document.id);
            if (!generated && !documentId) {
              commitReceiptNumber();
              setGenerated(true);
            }
            return pdf;
          }}
          afterGenerate={async () => syncRef.current ?? { messages: [], warnings: [], links: [] }}
        />
        <Button variant="outline" onClick={startNewReceipt}>
          Nuevo recibo
        </Button>
      </div>
    </DocumentPage>
  );
}
