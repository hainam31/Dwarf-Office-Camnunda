package de.dwarfoffice.worker;

import org.camunda.bpm.client.ExternalTaskClient;

public class ExternalTaskWorker {

    public static void main(String[] args) {

        System.out.println("Dwarf Office External Task Worker");
        System.out.println("Verbinde mit Camunda...");

        ExternalTaskClient client = ExternalTaskClient.create()
                .baseUrl("http://localhost:8080/engine-rest")
                .asyncResponseTimeout(10000)
                .build();

        client.subscribe("dwarf-office-topic")
                .lockDuration(10000)
                .handler((externalTask, externalTaskService) -> {

                    System.out.println("Aufgabe empfangen!");
                    System.out.println("Task ID: " + externalTask.getId());

                    externalTaskService.complete(externalTask);

                    System.out.println("Aufgabe erfolgreich abgeschlossen.");
                })
                .open();

        System.out.println("Worker wartet auf Aufgaben...");
    }
}
