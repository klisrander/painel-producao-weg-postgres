import type { Locale } from "@panel/contracts";
export type HelpTopic = {
  id: string;
  title: string;
  steps: string[];
  note: string;
};
export type HelpFaq = { question: string; answer: string };
type Guide = { topics: HelpTopic[]; questions: HelpFaq[] };

const pt: Guide = {
  topics: [
    {
      id: "start",
      title: "Primeiros passos",
      steps: [
        "Selecione Entrar com conta corporativa e conclua o acesso com sua conta WEG.",
        "Confira organização, unidade, fábrica e área. Os locais disponíveis dependem do seu acesso.",
        "Escolha a etapa, a linha, o turno e o período. Use o menu para trocar de tarefa; no celular, abra Menu.",
      ],
      note: "As permissões são concedidas pelo WBS via chamado. O painel não cadastra senhas nem libera administradores localmente.",
    },
    {
      id: "production",
      title: "Lançar e corrigir produção",
      steps: [
        "Em Produção, selecione Novo e confira a data operacional, a linha, a etapa e o turno.",
        "Informe quantidade e defeitos. Marque a produção extra somente quando ela for destinada à recuperação de atraso.",
        "Salve e confira o lançamento no histórico. Para corrigir, abra o registro e selecione Editar, conforme suas permissões.",
      ],
      note: "Um segundo lançamento soma produção; ele não substitui o primeiro. O turno que atravessa a meia-noite usa a data em que começou.",
    },
    {
      id: "stops",
      title: "Registrar paradas",
      steps: [
        "Abra Paradas e selecione Novo. Escolha linha, equipamento, turno e motivo.",
        "Informe a duração em minutos e descreva o ocorrido. Preencha início e fim reais quando disponíveis.",
        "Confira a data operacional e salve. Consulte os mesmos filtros para localizar a ocorrência.",
      ],
      note: "Relatórios antigos podem conter apenas a duração. Paradas simultâneas podem se sobrepor; a soma dos minutos não representa necessariamente tempo único da linha parada.",
    },
    {
      id: "targets",
      title: "Configurar CAP e metas por turno",
      steps: [
        "Com permissão de gestão de metas, abra CAP e metas e escolha a data de vigência.",
        "Confira a grade por linha, etapa e turno. Selecione a configuração que deseja editar.",
        "Informe CAP e meta de eficiência, ou a meta em peças. Confira se a operação está ativa e salve.",
      ],
      note: "Campo vazio significa não definido; zero é uma configuração válida. Novas versões valem a partir da vigência. Os lançamentos já salvos mantêm a referência histórica usada na sua criação.",
    },
    {
      id: "monitoring",
      title: "Acompanhar linhas e turnos",
      steps: [
        "Abra Acompanhamento para consultar a produção por dia, linha e turno.",
        "Em Evolução, selecione um dia do gráfico para ver os detalhes dos turnos e das linhas.",
        "Compare cada etapa separadamente e use os filtros para consultar o recorte desejado.",
      ],
      note: "Bobinagem e Inserção, assim como outras etapas consecutivas, são apresentadas separadamente. Um traço significa ausência de lançamento, diferente de produção zero registrada.",
    },
    {
      id: "exports",
      title: "Consultar históricos e baixar Excel",
      steps: [
        "Abra Produção ou Paradas e escolha os filtros de local, período, linha e turno.",
        "Escolha a quantidade de registros por página e navegue em Anterior e Próxima.",
        "Use Baixar Excel ou Baixar CSV para exportar todos os registros do filtro, inclusive os de outras páginas.",
      ],
      note: "A exportação respeita suas permissões e o escopo da unidade. Para períodos muito grandes, divida a consulta em intervalos menores.",
    },
    {
      id: "plans",
      title: "Planejar o Zero Atraso",
      steps: [
        "Abra Zero Atraso e crie ou escolha um cenário para a área, etapa e linha.",
        "Preencha atraso inicial, programado e previsão de cada dia. O realizado automático vem dos lançamentos.",
        "Confira ações e custos. Encerre o dia após conferir os turnos, salve o plano e exporte o cenário para Excel.",
      ],
      note: "Datas passadas usam realizado; datas futuras usam previsão. Hoje mantém a previsão até ser encerrado. Ajustes manuais precisam de justificativa. Dias incompletos deixam o saldo desconhecido, em vez de assumir zero.",
    },
    {
      id: "indicators",
      title: "Entender os indicadores",
      steps: [
        "Produção é a soma das peças no recorte selecionado. PPM = defeitos ÷ produção × 1.000.000.",
        "Eficiência = produção com CAP definida ÷ CAP correspondente × 100. O atingimento compara a produção com meta definida à soma dessas metas.",
        "CAP, metas e dados ausentes são apresentados explicitamente. No Zero Atraso, saldo negativo indica atraso; zero ou positivo indica equilíbrio ou adiantamento.",
      ],
      note: "Produção sem CAP ou meta continua visível, mas fica fora da respectiva comparação. Dados ausentes não devem ser interpretados como zero.",
    },
    {
      id: "access",
      title: "Acessos e suporte",
      steps: [
        "Consulte Acessos para conferir o escopo liberado para sua conta.",
        "Solicite inclusão ou alteração de acesso pelo processo de chamados e WBS da WEG.",
        "Ao relatar um erro, informe unidade, área, data e a tarefa realizada. Use Sair ao terminar.",
      ],
      note: "Após 15 minutos sem interação, entre novamente e confira seu último registro salvo. Senhas, tokens e códigos de autenticação devem permanecer nos canais corporativos apropriados.",
    },
  ],
  questions: [
    {
      question: "Por que não vejo uma unidade ou um item do menu?",
      answer:
        "A conta precisa da liberação correspondente no WBS e do escopo da unidade. Solicite a revisão pelo processo de chamados da TI.",
    },
    {
      question: "Como alterar minha senha?",
      answer:
        "A senha é administrada pelo serviço corporativo da WEG. Use o processo de recuperação ou alteração de senha indicado pela TI.",
    },
    {
      question: "Por que a meta aparece como Não definida?",
      answer:
        "Pode não existir uma configuração vigente para aquela linha, etapa e turno. A gestão autorizada deve conferir a vigência. O painel não inventa metas.",
    },
    {
      question: "O Excel baixa somente a página aberta?",
      answer:
        "Não. Excel e CSV incluem todos os registros que correspondem aos filtros, respeitando o limite de exportação e o acesso à unidade.",
    },
    {
      question: "Por que a edição do lançamento foi recusada?",
      answer:
        "Confira as permissões e o período permitido para edição. Se outra pessoa atualizou o registro, consulte-o novamente antes de salvar. Data, turno e local não podem ser trocados durante a edição.",
    },
    {
      question: "O acompanhamento fica disponível sem login?",
      answer:
        "Na versão corporativa, a consulta exige conta WEG e permissão de leitura da unidade. Isso inclui o quadro de acompanhamento.",
    },
  ],
};
const en: Guide = {
  topics: [
    {
      id: "start",
      title: "Getting started",
      steps: [
        "Select Sign in with corporate account and complete sign-in with your WEG account.",
        "Check the organization, unit, factory and area. Available locations depend on your access.",
        "Choose the stage, line, shift and period. Use the navigation menu; on a phone, open Menu.",
      ],
      note: "Access is granted through WBS and the service desk. The dashboard does not manage passwords or grant administrator access locally.",
    },
    {
      id: "production",
      title: "Record and correct production",
      steps: [
        "In Production, select New and check the operational date, line, stage and shift.",
        "Enter quantity and defects. Mark extra production only when it is intended to recover backlog.",
        "Save and check the entry in history. To correct it, open the entry and select Edit, according to your permissions.",
      ],
      note: "A second entry adds production; it does not replace the first. An overnight shift uses the date on which it starts.",
    },
    {
      id: "stops",
      title: "Record stops",
      steps: [
        "Open Stops and select New. Choose the line, equipment, shift and reason.",
        "Enter duration in minutes and describe the issue. Provide actual start and end times when available.",
        "Check the operational date and save. Use the same filters to find the entry.",
      ],
      note: "Legacy reports may contain duration only. Simultaneous stops may overlap; summed minutes do not necessarily represent unique line downtime.",
    },
    {
      id: "targets",
      title: "Configure capacity and shift targets",
      steps: [
        "With target management permission, open Capacity and targets and select the effective date.",
        "Review the grid by line, stage and shift. Select the configuration to edit.",
        "Enter capacity and target efficiency, or a quantity target. Check whether operation is active and save.",
      ],
      note: "Blank means undefined; zero is a valid setting. New versions apply from their effective date. Existing entries retain their historical configuration reference.",
    },
    {
      id: "monitoring",
      title: "Monitor lines and shifts",
      steps: [
        "Open Production board to view production by day, line and shift.",
        "In Progress, select a chart day to review shift and line details.",
        "Compare each stage separately and use filters to select the relevant scope.",
      ],
      note: "Winding and Insertion, like other consecutive stages, are displayed separately. A dash means no entry, unlike a recorded zero.",
    },
    {
      id: "exports",
      title: "Review history and download Excel",
      steps: [
        "Open Production or Stops and select location, period, line and shift filters.",
        "Choose the number of entries per page and use Previous and Next.",
        "Select Download Excel or Download CSV to export all matching entries, including other pages.",
      ],
      note: "Exports respect your permissions and unit scope. For very large periods, split the query into smaller intervals.",
    },
    {
      id: "plans",
      title: "Plan Zero Backlog",
      steps: [
        "Open Zero Backlog and create or select a scenario for the area, stage and line.",
        "Enter opening backlog, scheduled quantity and daily forecast. Automatic actuals come from production entries.",
        "Review actions and costs. Close a day after reviewing shifts, save the plan and export the scenario to Excel.",
      ],
      note: "Past days use actuals; future days use forecasts. Today uses forecast until closed. Manual overrides require a reason. Incomplete days leave balance unknown instead of assuming zero.",
    },
    {
      id: "indicators",
      title: "Understand indicators",
      steps: [
        "Production is the sum of pieces in the selected scope. PPM = defects ÷ production × 1,000,000.",
        "Efficiency = production with defined capacity ÷ corresponding capacity × 100. Attainment compares production with a defined target against those targets.",
        "Capacity, targets and missing data are shown explicitly. In Zero Backlog, a negative balance indicates backlog; zero or positive indicates balance or surplus.",
      ],
      note: "Production without capacity or a target remains visible but is excluded from the corresponding comparison. Missing data must not be interpreted as zero.",
    },
    {
      id: "access",
      title: "Access and support",
      steps: [
        "Open Access to review the scope granted to your account.",
        "Request access changes through WEG's service desk and WBS process.",
        "When reporting an issue, include the unit, area, date and task. Sign out when finished.",
      ],
      note: "After 15 minutes without interaction, sign in again and check your last saved entry. Keep passwords, tokens and authentication codes in the appropriate corporate channels.",
    },
  ],
  questions: [
    {
      question: "Why is a unit or menu item missing?",
      answer:
        "Your account needs the corresponding WBS grant and unit scope. Request a review through the IT service desk.",
    },
    {
      question: "How do I change my password?",
      answer:
        "Passwords are managed by WEG's corporate identity service. Use the recovery or password-change process provided by IT.",
    },
    {
      question: "Why is a target shown as Not defined?",
      answer:
        "There may be no effective configuration for that line, stage and shift. Authorized management should review its effective date. The dashboard does not invent targets.",
    },
    {
      question: "Does Excel include only the open page?",
      answer:
        "No. Excel and CSV include all entries matching the filters, subject to the export limit and your unit access.",
    },
    {
      question: "Why was editing an entry rejected?",
      answer:
        "Check your permissions and the allowed editing period. If another person updated the entry, reload it before saving. Date, shift and location cannot be changed during editing.",
    },
    {
      question: "Can the production board be viewed without signing in?",
      answer:
        "In the corporate version, viewing requires a WEG account and read permission for the unit. This includes the production board.",
    },
  ],
};
const es: Guide = {
  topics: [
    {
      id: "start",
      title: "Primeros pasos",
      steps: [
        "Seleccione Entrar con cuenta corporativa y complete el acceso con su cuenta WEG.",
        "Revise organización, unidad, fábrica y área. Los lugares disponibles dependen de su acceso.",
        "Seleccione etapa, línea, turno y período. Utilice el menú; en el celular, abra Menú.",
      ],
      note: "Los accesos se conceden mediante WBS y tickets. El panel no administra contraseñas ni libera administradores localmente.",
    },
    {
      id: "production",
      title: "Registrar y corregir producción",
      steps: [
        "En Producción, seleccione Nuevo y revise fecha operativa, línea, etapa y turno.",
        "Informe cantidad y defectos. Marque producción extra solo cuando esté destinada a recuperar atraso.",
        "Guarde y revise el registro en el historial. Para corregirlo, abra el registro y seleccione Editar, según sus permisos.",
      ],
      note: "Un segundo registro suma producción; no reemplaza el anterior. Un turno nocturno utiliza la fecha en que comienza.",
    },
    {
      id: "stops",
      title: "Registrar paradas",
      steps: [
        "Abra Paradas y seleccione Nuevo. Elija línea, equipo, turno y motivo.",
        "Informe la duración en minutos y describa el problema. Complete inicio y fin reales cuando estén disponibles.",
        "Revise la fecha operativa y guarde. Utilice los mismos filtros para localizar el registro.",
      ],
      note: "Los informes antiguos pueden contener solo la duración. Las paradas simultáneas pueden superponerse; sumar minutos no representa necesariamente tiempo único de línea parada.",
    },
    {
      id: "targets",
      title: "Configurar capacidad y metas por turno",
      steps: [
        "Con permiso para gestionar metas, abra Capacidad y metas y elija la fecha de vigencia.",
        "Revise la cuadrícula por línea, etapa y turno. Seleccione la configuración que desea editar.",
        "Informe capacidad y meta de eficiencia, o meta en piezas. Revise si la operación está activa y guarde.",
      ],
      note: "Vacío significa no definido; cero es una configuración válida. Las nuevas versiones rigen desde su vigencia. Los registros existentes conservan su referencia histórica.",
    },
    {
      id: "monitoring",
      title: "Seguir líneas y turnos",
      steps: [
        "Abra Seguimiento para consultar producción por día, línea y turno.",
        "En Evolución, seleccione un día del gráfico para ver detalles por turno y línea.",
        "Compare cada etapa por separado y utilice los filtros para elegir el alcance deseado.",
      ],
      note: "Bobinado e Inserción, como otras etapas consecutivas, se presentan por separado. Un guion indica ausencia de registro, distinto de un cero registrado.",
    },
    {
      id: "exports",
      title: "Consultar historiales y descargar Excel",
      steps: [
        "Abra Producción o Paradas y elija los filtros de lugar, período, línea y turno.",
        "Elija la cantidad de registros por página y utilice Anterior y Siguiente.",
        "Seleccione Descargar Excel o Descargar CSV para exportar todos los registros del filtro, incluidas otras páginas.",
      ],
      note: "La exportación respeta sus permisos y el alcance de la unidad. Para períodos muy grandes, divida la consulta en intervalos menores.",
    },
    {
      id: "plans",
      title: "Planificar Cero Atraso",
      steps: [
        "Abra Cero Atraso y cree o seleccione un escenario para el área, etapa y línea.",
        "Complete atraso inicial, programación y previsión diaria. El real automático proviene de los registros de producción.",
        "Revise acciones y costos. Cierre el día tras revisar los turnos, guarde el plan y exporte el escenario a Excel.",
      ],
      note: "Las fechas pasadas usan el real; las futuras, la previsión. Hoy mantiene la previsión hasta su cierre. Los ajustes manuales requieren motivo. Los días incompletos dejan el saldo desconocido en lugar de asumir cero.",
    },
    {
      id: "indicators",
      title: "Entender los indicadores",
      steps: [
        "Producción es la suma de piezas en el alcance seleccionado. PPM = defectos ÷ producción × 1.000.000.",
        "Eficiencia = producción con capacidad definida ÷ capacidad correspondiente × 100. El cumplimiento compara producción con meta definida con dichas metas.",
        "Capacidad, metas y datos faltantes se muestran explícitamente. En Cero Atraso, saldo negativo indica atraso; cero o positivo indica equilibrio o adelanto.",
      ],
      note: "La producción sin capacidad o meta sigue visible, pero queda fuera de la comparación correspondiente. Los datos ausentes no deben interpretarse como cero.",
    },
    {
      id: "access",
      title: "Accesos y soporte",
      steps: [
        "Consulte Accesos para revisar el alcance liberado para su cuenta.",
        "Solicite cambios de acceso por el proceso de tickets y WBS de WEG.",
        "Al informar un error, indique unidad, área, fecha y tarea. Utilice Salir al terminar.",
      ],
      note: "Tras 15 minutos sin interacción, vuelva a entrar y revise su último registro guardado. Mantenga contraseñas, tokens y códigos de autenticación en los canales corporativos apropiados.",
    },
  ],
  questions: [
    {
      question: "¿Por qué falta una unidad o una opción del menú?",
      answer:
        "La cuenta necesita la concesión correspondiente en WBS y el alcance de la unidad. Solicite revisión mediante un ticket a TI.",
    },
    {
      question: "¿Cómo cambio mi contraseña?",
      answer:
        "La contraseña es administrada por el servicio corporativo de WEG. Utilice el proceso de recuperación o cambio indicado por TI.",
    },
    {
      question: "¿Por qué la meta aparece como No definida?",
      answer:
        "Puede no existir una configuración vigente para esa línea, etapa y turno. La gestión autorizada debe revisar la vigencia. El panel no inventa metas.",
    },
    {
      question: "¿Excel incluye solo la página abierta?",
      answer:
        "No. Excel y CSV incluyen todos los registros de los filtros, respetando el límite de exportación y el acceso a la unidad.",
    },
    {
      question: "¿Por qué se rechazó editar un registro?",
      answer:
        "Revise sus permisos y el período de edición permitido. Si otra persona actualizó el registro, vuelva a consultarlo antes de guardar. Fecha, turno y lugar no pueden cambiarse durante la edición.",
    },
    {
      question: "¿El seguimiento está disponible sin iniciar sesión?",
      answer:
        "En la versión corporativa, la consulta requiere una cuenta WEG y permiso de lectura de la unidad. Esto incluye el cuadro de seguimiento.",
    },
  ],
};
export const helpContent: Record<Locale, Guide> = {
  "pt-BR": pt,
  "en-US": en,
  "es-ES": es,
};
