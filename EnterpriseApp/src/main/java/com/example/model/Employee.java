package com.example.model;

import org.springframework.data.mongodb.core.mapping.Document;

@Document
public class Employee {

	private String id;
	private String name;
	private String email;
	private double salary;
}
