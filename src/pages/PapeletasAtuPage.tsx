import { useState } from 'react'
import { Page, PageBody } from '@blinkdotnew/ui'
import { ExternalLink } from 'lucide-react'

const SAT_CONSULTAS_URL = 'https://www.sat.gob.pe/VirtualSAT/principal.aspx'

export function PapeletasAtuPage() {
  const [mostrarConsulta, setMostrarConsulta] = useState(false)

  return (
    <Page>
      <PageBody>
        <div className="w-full px-4">
          {!mostrarConsulta ? (
            <div className="flex flex-col items-center justify-center min-h-[600px] space-y-8">
              <h1 className="text-5xl font-bold text-blue-600">CONSULTA DE PAPELETAS</h1>
              <p className="text-xl text-gray-600 text-center max-w-2xl">
                Consulta el estado de tus papeletas ATU utilizando el sistema del SAT
              </p>
              <button
                onClick={() => setMostrarConsulta(true)}
                className="bg-green-700 hover:bg-green-800 text-white font-bold py-4 px-12 rounded-lg text-xl transition-colors"
              >
                Consultar Papeletas ATU
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <button
                onClick={() => setMostrarConsulta(false)}
                className="bg-gray-500 hover:bg-gray-600 text-white font-bold py-2 px-6 rounded-lg transition-colors mb-4"
              >
                ← Volver
              </button>
              <div
                className="border-2 border-green-700 rounded-lg overflow-hidden"
                style={{ height: '800px' }}
              >
                <div className="w-full h-full flex flex-col items-center justify-center gap-4 p-6 text-center bg-white">
                  <p className="text-lg font-semibold text-gray-800">
                    El SAT no permite mostrar su consulta dentro de un iframe.
                  </p>
                  <p className="text-sm text-gray-600 max-w-xl">
                    Te llevaremos al sitio oficial del SAT en una pestaña nueva para que inicies tu consulta de forma segura.
                  </p>
                  <a
                    href={SAT_CONSULTAS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 bg-green-700 hover:bg-green-800 text-white font-bold py-3 px-8 rounded-lg transition-colors"
                  >
                    Abrir consulta en el SAT
                    <ExternalLink size={18} />
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </PageBody>
    </Page>
  )
}
